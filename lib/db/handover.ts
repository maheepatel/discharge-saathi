import "server-only";
import { doseLogMemory, type DoseRow } from "@/lib/agent/dose-store";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { listNurseNotes, type NurseNote } from "@/lib/notes/store";
import { NurseReportSchema } from "@/lib/notes/report";

// Inputs for the ward handover sheet: each patient's dose replies and nurse
// notes since `sinceIso`, in two queries (not two per patient).

export async function handoverInputs(staff: StaffContext, patientIds: string[], sinceIso: string): Promise<{ doses: Map<string, DoseRow[]>; notes: Map<string, NurseNote[]> }> {
  const doses = new Map<string, DoseRow[]>();
  const notes = new Map<string, NurseNote[]>();
  if (!patientIds.length) return { doses, notes };
  const push = <T,>(m: Map<string, T[]>, id: string, row: T) => m.set(id, [...(m.get(id) ?? []), row]);

  if (staff.mode === "demo") {
    for (const id of patientIds) {
      for (const d of await doseLogMemory(id)) if (d.sent_at >= sinceIso) push(doses, id, d);
      for (const n of await listNurseNotes(staff, id)) if (n.created_at >= sinceIso) push(notes, id, n);
    }
    return { doses, notes };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { doses, notes };
  const ids = patientIds.slice(0, 200);
  const [d, n] = await Promise.all([
    supabase.from("dose_reminders").select("*").in("patient_id", ids).gte("sent_at", sinceIso).limit(2000),
    supabase.from("nurse_notes").select("id, patient_id, author_name, raw_text, report, created_at").in("patient_id", ids).gte("created_at", sinceIso).order("created_at").limit(1000),
  ]);
  for (const row of (d.error ? [] : d.data ?? []) as DoseRow[]) push(doses, row.patient_id, row);
  for (const row of n.error ? [] : n.data ?? []) {
    const report = NurseReportSchema.safeParse(row.report);
    if (report.success) push(notes, row.patient_id as string, { ...(row as NurseNote), report: report.data });
  }
  return { doses, notes };
}
