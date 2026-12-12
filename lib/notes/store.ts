import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { log } from "@/lib/log";
import { NurseReportSchema, type NurseReport } from "@/lib/notes/report";

// Nurse notes (migration 0010). Staff write through their own session, so RLS
// checks the hospital and that author = the signed-in user. Demo mode keeps
// notes in server memory.

export type NurseNote = { id: string; patient_id: string; author_name: string | null; raw_text: string; report: NurseReport; created_at: string };

const g = globalThis as typeof globalThis & { __dsNotes?: Array<NurseNote & { hospital_id: string }> };
const mem = (g.__dsNotes ??= []);

export async function saveNurseNote(staff: StaffContext, patientId: string, rawText: string, report: NurseReport, authorName: string | null): Promise<NurseNote | null> {
  const row = { patient_id: patientId, author_name: authorName, raw_text: rawText.slice(0, 20000), report };
  if (staff.mode === "demo") {
    const note = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), hospital_id: staff.hospitalId };
    mem.push(note);
    return note;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("nurse_notes")
    .insert({ ...row, hospital_id: staff.hospitalId, author: staff.userId })
    .select("id, patient_id, author_name, raw_text, report, created_at")
    .single();
  if (error) {
    log.warn("nurse_note_save_failed", { code: error.code ?? "unknown" });
    return null;
  }
  return data as NurseNote;
}

const NoteRow = z.object({
  id: z.string(),
  patient_id: z.string(),
  author_name: z.string().nullable(),
  raw_text: z.string(),
  report: NurseReportSchema,
  created_at: z.string(),
});

export async function listNurseNotes(staff: StaffContext, patientId: string): Promise<NurseNote[]> {
  if (staff.mode === "demo") {
    return mem.filter((n) => n.hospital_id === staff.hospitalId && n.patient_id === patientId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("nurse_notes")
    .select("id, patient_id, author_name, raw_text, report, created_at")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return []; // table not migrated yet: page still works
  return (data ?? []).flatMap((r) => {
    const p = NoteRow.safeParse(r);
    return p.success ? [p.data] : [];
  });
}
