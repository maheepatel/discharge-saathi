import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow, type StaffContext } from "@/lib/db/types";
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
