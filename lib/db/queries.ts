import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { PlanFieldsSchema, type PlanFields } from "@/lib/ai/schemas";

// Every query takes the staff context and scopes to its hospital. In Supabase
// mode RLS enforces the same thing again in the database.

export async function listPatients(staff: StaffContext): Promise<PatientRow[]> {
  if (staff.mode === "demo") {
    return demoStore()
      .patients.filter((p) => p.hospital_id === staff.hospitalId)
      .sort((a, b) => b.discharge_date.localeCompare(a.discharge_date));
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const { data, error } = await supabase
    .from("patients")
    .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status")
    .eq("hospital_id", staff.hospitalId)
    .order("discharge_date", { ascending: false })
    .limit(200);
  if (error) throw new Error(`patients query failed: ${error.code}`);
  return z.array(PatientRowSchema).parse(data);
}

/** Each patient's latest APPROVED plan fields (for schedules on the dashboard). */
export async function approvedFieldsByPatient(staff: StaffContext, patientIds: string[]): Promise<Map<string, PlanFields>> {
  const out = new Map<string, PlanFields>();
  if (patientIds.length === 0) return out;
  let rows: { patient_id: string; fields: unknown; approved_at: string | null; created_at: string }[];
  if (staff.mode === "demo") {
    const ids = new Set(patientIds);
    rows = demoStore().plans.filter((p) => ids.has(p.patient_id));
  } else {
    const supabase = await createSupabaseServerClient();
    if (!supabase) return out;
    const { data, error } = await supabase
      .from("plans")
      .select("patient_id, fields, approved_at, created_at")
      .in("patient_id", patientIds.slice(0, 200))
      .not("approved_at", "is", null);
    if (error) return out; // schedules fall back to the default days
    rows = (data ?? []) as typeof rows;
  }
  for (const r of [...rows].filter((r) => r.approved_at).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const parsed = PlanFieldsSchema.safeParse(r.fields);
    if (parsed.success) out.set(r.patient_id, parsed.data);
  }
  return out;
}
