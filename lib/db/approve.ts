import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { PlanFieldsSchema } from "@/lib/ai/schemas";
import { allergyWarnings, doseWarnings } from "@/lib/text/dose-guard";

/** Dose and allergy warnings on a stored plan (server-side copy of the review-page check). */
export function planWarnings(fields: unknown, rawText?: string | null): number {
  const f = PlanFieldsSchema.safeParse(fields);
  if (!f.success) return 0;
  return (
    allergyWarnings(f.data.medicines, f.data.allergies).length +
    doseWarnings(f.data.medicines, { notes: f.data.notes, rawText, conditions: f.data.conditions }).length
  );
}

// Approving locks the latest plan: approved_by + approved_at, patient → approved.
// Idempotent. Only after this may anything reach the family (T5).
export async function approvePlan(staff: StaffContext, patientId: string, confirmedWarnings = false): Promise<"ok" | "not_found" | "empty" | "warnings"> {
  if (!z.uuid().safeParse(patientId).success) return "not_found";
  const now = new Date().toISOString();
  if (staff.mode === "demo") {
    const store = demoStore();
    const patient = store.patients.find((p) => p.id === patientId && p.hospital_id === staff.hospitalId);
    const plan = store.plans.filter((p) => p.patient_id === patientId).at(-1);
    if (!patient || !plan) return "not_found";
    const fields = plan.fields as { medicines?: unknown[] };
    if (!fields.medicines?.length) return "empty";
    if (!plan.approved_at && !confirmedWarnings && planWarnings(plan.fields, plan.raw_text) > 0) return "warnings";
    if (!plan.approved_at) {
      plan.approved_at = now;
      plan.approved_by = staff.userId;
    }
    if (patient.status === "draft") patient.status = "approved";
    return "ok";
  }
  const db = await createSupabaseServerClient();
  if (!db) throw new Error("Supabase is not configured");
  const { data: patient } = await db.from("patients").select("id, status").eq("id", patientId).eq("hospital_id", staff.hospitalId).maybeSingle();
  if (!patient) return "not_found";
  const { data: plan } = await db
    .from("plans")
    .select("id, fields, raw_text, approved_at")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!plan) return "not_found";
  if (!(plan.fields as { medicines?: unknown[] })?.medicines?.length) return "empty";
  if (!plan.approved_at && !confirmedWarnings && planWarnings(plan.fields, plan.raw_text) > 0) return "warnings";
  if (!plan.approved_at) {
    const { error } = await db.from("plans").update({ approved_at: now, approved_by: staff.userId }).eq("id", plan.id).is("approved_at", null);
    if (error) throw new Error(`approve failed: ${error.code}`);
    await db.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: "plan_approved", entity: "plan", entity_id: plan.id });
  }
  if (patient.status === "draft") await db.from("patients").update({ status: "approved" }).eq("id", patientId);
  return "ok";
}
