import "server-only";
import { z } from "zod";
import rulebook from "@/content/rules/c-section.json";
import { emptyPlanFields, PlanFieldsSchema, type PlanFields } from "@/lib/ai/schemas";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow, type PlanRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import type { Language } from "@/lib/config/constants";

export type NewDraft = {
  displayName: string;
  phoneE164: string;
  language: Language;
  dischargeDate: string;
  procedure: string;
  source: PlanRow["source"];
  rawText: string | null;
  fields: PlanFields;
};

// Creates a draft patient + unapproved plan in the staff member's hospital.
// Nothing is sent to anyone: sending requires approval (T5).
export async function createDraft(staff: StaffContext, d: NewDraft): Promise<{ patientId: string }> {
  if (staff.mode === "demo") {
    const store = demoStore();
    const patientId = crypto.randomUUID();
    store.patients.push({
      id: patientId,
      hospital_id: staff.hospitalId,
      display_name: d.displayName,
      phone_e164: d.phoneE164,
      language: d.language,
      procedure: d.procedure,
      discharge_date: d.dischargeDate,
      status: "draft",
    });
    store.plans.push({
      id: crypto.randomUUID(),
      patient_id: patientId,
      source: d.source,
      raw_text: d.rawText,
      fields: d.fields,
      rulebook_version: rulebook.version,
      approved_by: null,
      approved_at: null,
      created_at: new Date().toISOString(),
    });
    return { patientId };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data: patient, error } = await supabase
    .from("patients")
    .insert({
      hospital_id: staff.hospitalId,
      display_name: d.displayName,
      phone_e164: d.phoneE164,
      language: d.language,
      procedure: d.procedure,
      discharge_date: d.dischargeDate,
      status: "draft",
    })
    .select("id")
    .single();
  if (error || !patient) throw new Error(`patient insert failed: ${error?.code ?? "none"}`);
  const patientId = z.object({ id: z.uuid() }).parse(patient).id;

  const { error: planError } = await supabase.from("plans").insert({
    patient_id: patientId,
    source: d.source,
    raw_text: d.rawText,
    fields: d.fields,
    rulebook_version: rulebook.version,
  });
  if (planError) throw new Error(`plan insert failed: ${planError.code}`);
  return { patientId };
}

export type DraftView = { patient: PatientRow; rawText: string | null; fields: PlanFields; approved: boolean; hasPlan: boolean };

// The latest plan for a patient in this hospital, or null (also for other hospitals).
export async function getLatestPlan(staff: StaffContext, patientId: string): Promise<DraftView | null> {
  if (!z.uuid().safeParse(patientId).success) return null;

  let patient: unknown;
  let plan: { raw_text: string | null; fields: unknown; approved_at: string | null } | undefined;
  if (staff.mode === "demo") {
    const store = demoStore();
    patient = store.patients.find((p) => p.id === patientId && p.hospital_id === staff.hospitalId);
    plan = patient ? store.plans.filter((p) => p.patient_id === patientId).at(-1) : undefined;
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) throw new Error("Supabase is not configured");
    const p = await supabase
      .from("patients")
      .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status")
      .eq("id", patientId)
      .eq("hospital_id", staff.hospitalId)
      .maybeSingle();
    patient = p.data ?? undefined;
    if (patient) {
      const pl = await supabase
        .from("plans")
        .select("raw_text, fields, approved_at")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      plan = pl.data ?? undefined;
    }
  }
  if (!patient) return null;
  if (!plan) {
    return { patient: PatientRowSchema.parse(patient), rawText: null, fields: emptyPlanFields(), approved: false, hasPlan: false };
  }
  // A plan saved under an older schema must not crash the review screen:
  // show it empty and flagged so the nurse re-checks against the original.
  const parsedFields = PlanFieldsSchema.safeParse(plan.fields);
  return {
    patient: PatientRowSchema.parse(patient),
    rawText: plan.raw_text,
    fields: parsedFields.success ? parsedFields.data : { ...emptyPlanFields(), uncertain: ["all"] },
    approved: plan.approved_at !== null,
    hasPlan: true,
  };
}

/**
 * Many drafts at once (Excel import). Two database calls in total, not two per
 * row. Plans start empty and marked for review: no AI call per row (cost).
 */
export async function createDraftsBatch(staff: StaffContext, drafts: NewDraft[]): Promise<{ patientIds: string[] }> {
  if (drafts.length === 0) return { patientIds: [] };
  if (staff.mode === "demo") {
    const ids: string[] = [];
    for (const d of drafts) ids.push((await createDraft(staff, d)).patientId);
    return { patientIds: ids };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("patients")
    .insert(
      drafts.map((d) => ({
        hospital_id: staff.hospitalId,
        display_name: d.displayName,
        phone_e164: d.phoneE164,
        language: d.language,
        procedure: d.procedure,
        discharge_date: d.dischargeDate,
        status: "draft",
      })),
    )
    .select("id");
  if (error || !data) throw new Error(`patients batch insert failed: ${error?.code ?? "none"}`);
  const ids = z.array(z.object({ id: z.uuid() })).parse(data).map((r) => r.id);
  if (ids.length !== drafts.length) throw new Error("patients batch insert returned the wrong count");
  const { error: planError } = await supabase.from("plans").insert(
    drafts.map((d, i) => ({
      patient_id: ids[i],
      source: d.source,
      raw_text: d.rawText,
      fields: d.fields,
      rulebook_version: rulebook.version,
    })),
  );
  if (planError) throw new Error(`plans batch insert failed: ${planError.code}`);
  return { patientIds: ids };
}
