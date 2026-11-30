import "server-only";
import { z } from "zod";
import { TIMING } from "@/lib/config/constants";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/db/supabase-server";
import { FlagRowSchema, type FlagRow, type FlagView, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { overdueForEscalation, sortFlags } from "@/lib/flags/core";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";
import { sendStaffAlert } from "@/lib/stubs/part-b";

// Flags: created from a triaged check-in, listed red-first on the dashboard,
// marked Called by a nurse, escalated when a red one waits too long (T14).

export async function createFlag(
  staff: StaffContext,
  patient: PatientRow,
  input: { level: "red" | "amber"; ruleIds: string[]; reasons: string[]; transcript: string; checkinId: string | null },
): Promise<string> {
  if (patient.hospital_id !== staff.hospitalId) throw new Error("cross-hospital flag refused");
  const evidence = {
    transcriptExcerpt: stripAadhaar(input.transcript).slice(0, 200),
    reasons: input.reasons.slice(0, 10),
  };
  if (staff.mode === "demo") {
    const id = crypto.randomUUID();
    demoStore().flags.push({
      id,
      patient_id: patient.id,
      level: input.level,
      rule_ids: input.ruleIds,
      created_at: new Date().toISOString(),
      called_at: null,
      escalated_at: null,
      called_by: null,
      evidence,
    });
    return id;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) throw new Error("Supabase is not configured");
  const { data, error } = await admin
    .from("flags")
    .insert({ patient_id: patient.id, checkin_id: input.checkinId, level: input.level, rule_ids: input.ruleIds, evidence })
    .select("id")
    .single();
  if (error || !data) throw new Error(`flag insert failed: ${error?.code ?? "none"}`);
  return z.object({ id: z.uuid() }).parse(data).id;
}

export async function listOpenFlagViews(staff: StaffContext): Promise<FlagView[]> {
  if (staff.mode === "demo") {
    const store = demoStore();
    const names = new Map(store.patients.filter((p) => p.hospital_id === staff.hospitalId).map((p) => [p.id, p.display_name]));
    const open = store.flags.filter((f) => f.called_at === null && names.has(f.patient_id));
    return sortFlags(open).map((f) => ({ ...f, patientName: names.get(f.patient_id) ?? "Patient" }));
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("flags")
    .select("id, patient_id, level, rule_ids, created_at, called_at, escalated_at, called_by, evidence, patients(display_name)")
    .is("called_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(`flags query failed: ${error.code}`);
  const rows = z
    .array(FlagRowSchema.extend({ patients: z.object({ display_name: z.string() }).nullable().optional() }))
    .parse(data);
  return sortFlags(rows).map(({ patients, ...f }) => ({ ...f, patientName: patients?.display_name ?? "Patient" }));
}

/** Idempotent: a second call changes nothing. Returns false if not found here. */
export async function markFlagCalled(staff: StaffContext, flagId: string): Promise<boolean> {
  if (!z.uuid().safeParse(flagId).success) return false;
  if (staff.mode === "demo") {
    const store = demoStore();
    const ids = new Set(store.patients.filter((p) => p.hospital_id === staff.hospitalId).map((p) => p.id));
    const flag = store.flags.find((f) => f.id === flagId && ids.has(f.patient_id));
    if (!flag) return false;
    if (flag.called_at === null) {
      flag.called_at = new Date().toISOString();
      flag.called_by = staff.userId;
    }
    return true;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  // RLS (flags_mark_called) limits this to the caller's hospital and to called_by = auth.uid().
  const { data: existing } = await supabase.from("flags").select("id, called_at").eq("id", flagId).maybeSingle();
  if (!existing) return false;
  if (existing.called_at) return true;
  const { error } = await supabase
    .from("flags")
    .update({ called_at: new Date().toISOString(), called_by: staff.userId })
    .eq("id", flagId)
    .is("called_at", null);
  if (error) throw new Error(`flag update failed: ${error.code}`);
  await supabase.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: "flag_called", entity: "flag", entity_id: flagId });
  return true;
}

/** Escalates overdue red flags for this hospital and alerts the ward. */
export async function escalateOverdue(staff: StaffContext, requestId: string, now = Date.now()): Promise<number> {
  const afterMs = env.DEMO_MODE ? TIMING.escalateAfterMsDemo : TIMING.escalateAfterMs;
  const open = await listOpenFlagViews(staff);
  const due = overdueForEscalation(open, now, afterMs);
  if (due.length === 0) return 0;

  const stamp = new Date(now).toISOString();
  if (staff.mode === "demo") {
    const byId = new Map<string, FlagRow>(demoStore().flags.map((f) => [f.id, f]));
    for (const f of due) {
      const row = byId.get(f.id);
      if (row && row.escalated_at === null) row.escalated_at = stamp;
    }
  } else {
    const admin = createSupabaseAdminClient();
    if (!admin) throw new Error("Supabase is not configured");
    const { error } = await admin.from("flags").update({ escalated_at: stamp }).in("id", due.map((f) => f.id)).is("escalated_at", null);
    if (error) throw new Error(`escalation update failed: ${error.code}`);
  }
  for (const f of due) {
    // No patient name in the alert: the phone screen may be seen by others.
    await sendStaffAlert(staff, `Red flag not called for ${Math.round(afterMs / 60_000)} min. Rule ${f.rule_ids.join(", ")}. Open the dashboard.`, requestId);
  }
  log.warn("flags_escalated", { requestId, count: due.length });
  return due.length;
}
