import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import type { StaffContext } from "@/lib/db/types";
import { log } from "@/lib/log";
import type { Score } from "@/lib/nursing/scores";

// Approved nurse reports (migration 0011). Staff write through their own
// session, so RLS checks the hospital and that author = the signed-in user.
// Demo mode (or before the migration) keeps them in server memory.

export type NurseReportRow = {
  id: string;
  patient_id: string;
  template_id: string;
  patient_type: string | null;
  author_name: string | null;
  raw_text: string;
  fields: Record<string, string>;
  scores: Score[];
  warnings: string[];
  created_at: string;
};

const Row = z.object({
  id: z.string(),
  patient_id: z.string(),
  template_id: z.string(),
  patient_type: z.string().nullable(),
  author_name: z.string().nullable(),
  raw_text: z.string(),
  fields: z.record(z.string(), z.string()),
  scores: z.array(z.object({ label: z.string(), value: z.string(), tone: z.enum(["red", "amber", "green", "neutral"]), note: z.string().optional() })).catch([]),
  warnings: z.array(z.string()).catch([]),
  created_at: z.string(),
});
const COLS = "id, patient_id, template_id, patient_type, author_name, raw_text, fields, scores, warnings, created_at";

const g = globalThis as typeof globalThis & { __dsReports?: Array<NurseReportRow & { hospital_id: string }> };
const mem = (g.__dsReports ??= []);

export async function saveNurseReport(staff: StaffContext, r: Omit<NurseReportRow, "id" | "created_at" | "author_name">): Promise<NurseReportRow | null> {
  const row = { ...r, author_name: staff.displayName.slice(0, 120) };
  if (staff.mode === "demo") {
    const saved = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString(), hospital_id: staff.hospitalId };
    mem.push(saved);
    return saved;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("nurse_reports").insert({ ...row, hospital_id: staff.hospitalId, author: staff.userId }).select(COLS).single();
  if (error) {
    log.warn("nurse_report_save_failed", { code: error.code ?? "unknown" });
    return null;
  }
  const p = Row.safeParse(data);
  return p.success ? p.data : null;
}

export async function listNurseReports(staff: StaffContext, opts: { patientId?: string; limit?: number } = {}): Promise<NurseReportRow[]> {
  const limit = Math.min(opts.limit ?? 50, 200);
  if (staff.mode === "demo") {
    return mem
      .filter((r) => r.hospital_id === staff.hospitalId && (!opts.patientId || r.patient_id === opts.patientId))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit);
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  let q = supabase.from("nurse_reports").select(COLS).order("created_at", { ascending: false }).limit(limit);
  if (opts.patientId) q = q.eq("patient_id", opts.patientId);
  const { data, error } = await q;
  if (error) return []; // table not migrated yet: pages still work
  return (data ?? []).flatMap((x) => {
    const p = Row.safeParse(x);
    return p.success ? [p.data] : [];
  });
}
