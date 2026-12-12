import "server-only";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";

// Closing follow-up with an outcome (migration 0012). Status becomes 'closed'
// so no more WhatsApp messages go out; the outcome says why.

export const OUTCOMES = [
  { id: "recovered", label: "Recovered, fit: discharged from follow-up" },
  { id: "referred", label: "Referred to another hospital or specialist" },
  { id: "readmitted", label: "Readmitted" },
  { id: "lost_to_follow_up", label: "Lost to follow-up (not responding)" },
  { id: "lama", label: "Stopped care against medical advice (LAMA)" },
  { id: "died", label: "Died" },
] as const;
export type OutcomeId = (typeof OUTCOMES)[number]["id"];
export type Outcome = { outcome: OutcomeId; note: string | null; closedAt: string; closedBy: string | null };

const g = globalThis as typeof globalThis & { __dsOutcomes?: Map<string, Outcome> };
const mem = (g.__dsOutcomes ??= new Map());

export async function closeFollowUp(staff: StaffContext, patientId: string, outcome: OutcomeId, note: string | null): Promise<boolean> {
  const closedAt = new Date().toISOString();
  if (staff.mode === "demo") {
    const p = demoStore().patients.find((x) => x.id === patientId && x.hospital_id === staff.hospitalId);
    if (!p) return false;
    p.status = "closed";
    mem.set(patientId, { outcome, note, closedAt, closedBy: staff.displayName });
    return true;
  }
  const db = await createSupabaseServerClient();
  if (!db) return false;
  const { data, error } = await db
    .from("patients")
    .update({ status: "closed", outcome, outcome_note: note, closed_at: closedAt, closed_by: staff.userId })
    .eq("id", patientId)
    .select("id");
  if (error || !data?.length) return false;
  await db.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: `followup_closed_${outcome}`, entity: "patient", entity_id: patientId });
  return true;
}

export async function reopenFollowUp(staff: StaffContext, patientId: string): Promise<boolean> {
  if (staff.mode === "demo") {
    const p = demoStore().patients.find((x) => x.id === patientId && x.hospital_id === staff.hospitalId);
    if (!p) return false;
    p.status = "onboarded";
    mem.delete(patientId);
    return true;
  }
  const db = await createSupabaseServerClient();
  if (!db) return false;
  const { data, error } = await db.from("patients").update({ status: "onboarded", outcome: null, outcome_note: null, closed_at: null, closed_by: null }).eq("id", patientId).select("id");
  if (error || !data?.length) return false;
  await db.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: "followup_reopened", entity: "patient", entity_id: patientId });
  return true;
}

export async function getOutcome(staff: StaffContext, patientId: string): Promise<Outcome | null> {
  if (staff.mode === "demo") return mem.get(patientId) ?? null;
  const db = await createSupabaseServerClient();
  if (!db) return null;
  const { data, error } = await db.from("patients").select("outcome, outcome_note, closed_at").eq("id", patientId).maybeSingle();
  if (error || !data?.outcome) return null; // before migration 0012 the columns don't exist
  return { outcome: data.outcome as OutcomeId, note: (data.outcome_note as string | null) ?? null, closedAt: (data.closed_at as string | null) ?? "", closedBy: null };
}
