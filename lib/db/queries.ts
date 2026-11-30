import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { FlagRowSchema, PatientRowSchema, type FlagRow, type PatientRow, type StaffContext } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";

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

export async function listOpenFlags(staff: StaffContext): Promise<FlagRow[]> {
  if (staff.mode === "demo") {
    const ids = new Set(demoStore().patients.filter((p) => p.hospital_id === staff.hospitalId).map((p) => p.id));
    return demoStore().flags.filter((f) => f.called_at === null && ids.has(f.patient_id));
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  // RLS limits flags to this hospital's patients.
  const { data, error } = await supabase
    .from("flags")
    .select("id, patient_id, level, rule_ids, created_at, called_at, escalated_at")
    .is("called_at", null)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw new Error(`flags query failed: ${error.code}`);
  return z.array(FlagRowSchema).parse(data);
}
