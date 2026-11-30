import "server-only";
import { z } from "zod";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";

// Check-in rows. Reads go through RLS; inserts use the admin client because
// RLS gives staff read-only access to checkins. Every insert first proves the
// patient belongs to the caller's hospital.

export async function getPatient(staff: StaffContext, patientId: string): Promise<PatientRow | null> {
  if (!z.uuid().safeParse(patientId).success) return null;
  if (staff.mode === "demo") {
    return demoStore().patients.find((p) => p.id === patientId && p.hospital_id === staff.hospitalId) ?? null;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data } = await supabase
    .from("patients")
    .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status")
    .eq("id", patientId)
    .eq("hospital_id", staff.hospitalId)
    .maybeSingle();
  return data ? PatientRowSchema.parse(data) : null;
}

/** Check-in days already sent, per patient, for this hospital's patients. */
export async function sentCheckinDays(staff: StaffContext, patientIds: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (patientIds.length === 0) return out;
  const push = (id: string, day: number) => out.set(id, [...(out.get(id) ?? []), day]);
  if (staff.mode === "demo") {
    const ids = new Set(patientIds);
    for (const c of demoStore().checkins) if (ids.has(c.patient_id)) push(c.patient_id, c.day);
    return out;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase.from("checkins").select("patient_id, day").in("patient_id", patientIds).limit(1000);
  if (error) throw new Error(`checkins query failed: ${error.code}`);
  for (const r of z.array(z.object({ patient_id: z.uuid(), day: z.number() })).parse(data)) push(r.patient_id, r.day);
  return out;
}

/** Inserts the check-in row. The (patient_id, day) unique key stops doubles. */
export async function insertCheckin(staff: StaffContext, patient: PatientRow, day: number): Promise<{ checkinId: string } | { duplicate: true }> {
  if (patient.hospital_id !== staff.hospitalId) throw new Error("cross-hospital check-in refused");
  if (staff.mode === "demo") {
    const store = demoStore();
    if (store.checkins.some((c) => c.patient_id === patient.id && c.day === day)) return { duplicate: true };
    const id = crypto.randomUUID();
    store.checkins.push({ id, patient_id: patient.id, day, created_at: new Date().toISOString() });
    return { checkinId: id };
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase is not configured");
  const { data, error } = await admin.from("checkins").insert({ patient_id: patient.id, day }).select("id").single();
  if (error?.code === "23505") return { duplicate: true };
  if (error || !data) throw new Error(`checkin insert failed: ${error?.code ?? "none"}`);
  return { checkinId: z.object({ id: z.uuid() }).parse(data).id };
}
