import "server-only";
import { z } from "zod";
import { PlanFieldsSchema, type PlanFields } from "@/lib/ai/schemas";
import { doseLogMemory, type DoseRow } from "@/lib/agent/dose-store";
import { listAppointments, type Appointment } from "@/lib/appointments/store";
import { getPatient } from "@/lib/db/checkins";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { FlagRowSchema, PatientRowSchema, type FlagRow, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { listNurseNotes, type NurseNote } from "@/lib/notes/store";
import type { Level } from "@/lib/triage/types";

// Everything the patient page shows, scoped to the caller's hospital. Reads go
// through the staff session (RLS). Tables from newer migrations that are not
// there yet come back empty instead of breaking the page.

export type HistoryCheckin = { day: number; level: Level | null; answers: Record<string, unknown> | null; sentAt: string; completedAt: string | null };
export type HistoryPlan = { fields: PlanFields; createdAt: string; approvedAt: string | null; source: string };
export type PatientHistory = {
  patient: PatientRow;
  plans: HistoryPlan[];
  checkins: HistoryCheckin[];
  flags: FlagRow[];
  doses: DoseRow[];
  appointments: Appointment[];
  earlier: PatientRow[];
  notes: NurseNote[];
};

const CheckinRow = z.object({
  day: z.number(),
  level: z.enum(["green", "amber", "red"]).nullable().optional(),
  answers: z.record(z.string(), z.unknown()).nullable().optional(),
  created_at: z.string(),
  completed_at: z.string().nullable().optional(),
});

function toPlans(rows: Array<{ fields: unknown; created_at: string; approved_at: string | null; source: string }>): HistoryPlan[] {
  return rows
    .flatMap((r) => {
      const f = PlanFieldsSchema.safeParse(r.fields);
      return f.success ? [{ fields: f.data, createdAt: r.created_at, approvedAt: r.approved_at, source: r.source }] : [];
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function toCheckins(rows: unknown[]): HistoryCheckin[] {
  return rows
    .flatMap((r) => {
      const c = CheckinRow.safeParse(r);
      return c.success ? [{ day: c.data.day, level: c.data.level ?? null, answers: c.data.answers ?? null, sentAt: c.data.created_at, completedAt: c.data.completed_at ?? null }] : [];
    })
    .sort((a, b) => a.day - b.day);
}

export async function patientHistory(staff: StaffContext, patientId: string): Promise<PatientHistory | null> {
  const patient = await getPatient(staff, patientId);
  if (!patient) return null;
  const [appointments, notes] = await Promise.all([listAppointments(staff.hospitalId, { patientId, limit: 20 }), listNurseNotes(staff, patientId)]);

  if (staff.mode === "demo") {
    const s = demoStore();
    return {
      patient,
      plans: toPlans(s.plans.filter((p) => p.patient_id === patientId)),
      checkins: toCheckins(s.checkins.filter((c) => c.patient_id === patientId)),
      flags: s.flags.filter((f) => f.patient_id === patientId).sort((a, b) => a.created_at.localeCompare(b.created_at)),
      doses: await doseLogMemory(patientId),
      appointments,
      earlier: s.patients.filter((p) => p.hospital_id === staff.hospitalId && p.phone_e164 === patient.phone_e164 && p.id !== patientId),
      notes,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const [plans, checkins, flags, doses, earlier] = await Promise.all([
    supabase.from("plans").select("fields, created_at, approved_at, source").eq("patient_id", patientId).order("created_at").limit(20),
    supabase.from("checkins").select("day, level, answers, created_at, completed_at").eq("patient_id", patientId).limit(20),
    supabase.from("flags").select("*").eq("patient_id", patientId).order("created_at").limit(50),
    supabase.from("dose_reminders").select("*").eq("patient_id", patientId).order("dose_date", { ascending: false }).limit(300),
    supabase
      .from("patients")
      .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status")
      .eq("hospital_id", staff.hospitalId)
      .eq("phone_e164", patient.phone_e164)
      .neq("id", patientId)
      .order("discharge_date", { ascending: false })
      .limit(10),
  ]);
  return {
    patient,
    plans: toPlans((plans.data ?? []) as Parameters<typeof toPlans>[0]),
    checkins: toCheckins(checkins.data ?? []),
    flags: z.array(FlagRowSchema).catch([]).parse(flags.data ?? []),
    doses: doses.error ? [] : ((doses.data ?? []) as DoseRow[]),
    appointments,
    earlier: z.array(PatientRowSchema).catch([]).parse(earlier.data ?? []),
    notes,
  };
}

/** Latest completed check-in level per patient (dashboard health colour). */
export async function latestLevels(staff: StaffContext, patientIds: string[]): Promise<Map<string, Level>> {
  const out = new Map<string, Level>();
  if (!patientIds.length) return out;
  let rows: Array<{ patient_id: string; day: number; level?: string | null; completed_at?: string | null }>;
  if (staff.mode === "demo") {
    const ids = new Set(patientIds);
    rows = demoStore().checkins.filter((c) => ids.has(c.patient_id));
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return out;
    const { data, error } = await supabase.from("checkins").select("patient_id, day, level, completed_at").in("patient_id", patientIds.slice(0, 200)).not("level", "is", null).limit(1000);
    if (error) return out;
    rows = data ?? [];
  }
  for (const r of [...rows].sort((a, b) => a.day - b.day)) {
    if (r.completed_at && (r.level === "green" || r.level === "amber" || r.level === "red")) out.set(r.patient_id, r.level);
  }
  return out;
}

/** Sent check-ins per patient with send and answer times (silent-patient card). */
export async function sentCheckins(staff: StaffContext, patientIds: string[]): Promise<Map<string, { day: number; sentAt: string; completedAt: string | null }[]>> {
  const out = new Map<string, { day: number; sentAt: string; completedAt: string | null }[]>();
  if (!patientIds.length) return out;
  let rows: Array<{ patient_id: string; day: number; created_at: string; completed_at?: string | null }>;
  if (staff.mode === "demo") {
    const ids = new Set(patientIds);
    rows = demoStore().checkins.filter((c) => ids.has(c.patient_id));
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return out;
    const { data, error } = await supabase.from("checkins").select("patient_id, day, created_at, completed_at").in("patient_id", patientIds.slice(0, 200)).lte("day", 4).limit(1000);
    if (error) return out;
    rows = data ?? [];
  }
  for (const r of rows) {
    const list = out.get(r.patient_id) ?? [];
    list.push({ day: r.day, sentAt: r.created_at, completedAt: r.completed_at ?? null });
    out.set(r.patient_id, list);
  }
  return out;
}
