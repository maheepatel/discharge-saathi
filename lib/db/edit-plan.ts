import "server-only";
import { z } from "zod";
import { PlanFieldsSchema, sanitizePlanFields, type PlanFields } from "@/lib/ai/schemas";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";

// A nurse or doctor corrects the draft before approving it (task B1).
// Only an unapproved plan can change: once approved, the family may already
// have it, so a change means a new dictation. The same code-side cleaning as
// AI output applies (real dates, bounded lengths, no Aadhaar numbers).
// Saving clears the "check this" marks: a person has now checked the plan.

/** What the edit form sends: the plan fields, bounded and strict for parseJsonBody. */
const MedicineEditSchema = PlanFieldsSchema.shape.medicines.element.strict();

export const PlanEditSchema = PlanFieldsSchema.extend({
  medicines: z.array(MedicineEditSchema).max(20),
  woundCare: z.array(z.string().max(300)).max(20),
  warningSigns: z.array(z.string().max(300)).max(20),
  activity: z.array(z.string().max(300)).max(20),
  conditions: z.array(z.string().max(300)).max(10).optional(),
  allergies: z.array(z.string().max(300)).max(10).optional(),
  diet: z.array(z.string().max(300)).max(10).optional(),
}).strict();

export function cleanEdit(input: PlanFields): PlanFields {
  const trimmed: PlanFields = {
    ...input,
    medicines: input.medicines
      .map((m) => ({ ...m, name: m.name.trim(), dose: m.dose?.trim() || null, frequency: m.frequency?.trim() || null }))
      .filter((m) => m.name),
    followUpWith: input.followUpWith?.trim() || null,
    notes: input.notes?.trim() || null,
    dischargeDate: input.dischargeDate || null,
    followUpDate: input.followUpDate || null,
    uncertain: [],
  };
  return sanitizePlanFields(trimmed);
}

export async function updateDraftPlan(
  staff: StaffContext,
  patientId: string,
  input: PlanFields,
): Promise<"ok" | "not_found" | "approved"> {
  if (!z.uuid().safeParse(patientId).success) return "not_found";
  const fields = cleanEdit(input);
  if (staff.mode === "demo") {
    const store = demoStore();
    const patient = store.patients.find((p) => p.id === patientId && p.hospital_id === staff.hospitalId);
    const plan = patient ? store.plans.filter((p) => p.patient_id === patientId).at(-1) : undefined;
    if (!plan) return "not_found";
    if (plan.approved_at) return "approved";
    plan.fields = fields;
    return "ok";
  }
  const db = await createSupabaseServerClient();
  if (!db) throw new Error("Supabase is not configured");
  const { data: patient } = await db.from("patients").select("id").eq("id", patientId).eq("hospital_id", staff.hospitalId).maybeSingle();
  if (!patient) return "not_found";
  const { data: plan } = await db
    .from("plans")
    .select("id, approved_at")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!plan) return "not_found";
  if (plan.approved_at) return "approved";
  // `.is("approved_at", null)`: an approval that lands meanwhile wins.
  const { data: updated, error } = await db.from("plans").update({ fields }).eq("id", plan.id).is("approved_at", null).select("id");
  if (error) throw new Error(`plan edit failed: ${error.code}`);
  if (!updated?.length) return "approved";
  await db.from("audit_log").insert({ hospital_id: staff.hospitalId, actor: staff.userId, action: "plan_edited", entity: "plan", entity_id: plan.id });
  return "ok";
}
