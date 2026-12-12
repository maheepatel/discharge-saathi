import "server-only";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { log } from "@/lib/log";
import type { DoseAnswer } from "@/lib/agent/dose-reminders";
import type { Slot } from "@/lib/text/medicine-chart";

// Dose log (migration 0010, table dose_reminders): one row per patient per
// day per time of day. Claiming the row BEFORE sending makes a retried job
// skip it (unique key), and the button tap is stored on it. Without the table
// (or in demo mode) a per-server memory map keeps the same behaviour.

export type DoseRow = {
  id: string;
  hospital_id: string;
  patient_id: string;
  dose_date: string;
  slot: Slot;
  medicines: string[];
  sent_at: string;
  response: DoseAnswer | null;
  responded_at: string | null;
};

const g = globalThis as typeof globalThis & { __dsDoses?: Map<string, DoseRow>; __dsDoseTableMissing?: boolean };
const mem = (g.__dsDoses ??= new Map());

function db() {
  if (env.DEMO_MODE || g.__dsDoseTableMissing) return null;
  return createSupabaseAdminClient();
}

function missing(code: string | undefined): boolean {
  if (code === "PGRST205" || code === "42P01") {
    if (!g.__dsDoseTableMissing) log.warn("dose_table_missing", { hint: "run supabase/migrations/0010_doses_appointments_notes.sql" });
    g.__dsDoseTableMissing = true;
    return true;
  }
  return false;
}

/** Reserve today's reminder for this time of day. Null if it was already sent. */
export async function claimDoseReminder(hospitalId: string, patientId: string, date: string, slot: Slot, medicines: string[]): Promise<string | null> {
  const client = db();
  if (client) {
    const { data, error } = await client
      .from("dose_reminders")
      .insert({ hospital_id: hospitalId, patient_id: patientId, dose_date: date, slot, medicines })
      .select("id")
      .single();
    if (!error && data) return data.id as string;
    if (error?.code === "23505") return null;
    if (!missing(error?.code)) {
      log.warn("dose_claim_failed", { code: error?.code ?? "unknown" });
      return null;
    }
  }
  if ([...mem.values()].some((r) => r.patient_id === patientId && r.dose_date === date && r.slot === slot)) return null;
  const id = crypto.randomUUID();
  mem.set(id, { id, hospital_id: hospitalId, patient_id: patientId, dose_date: date, slot, medicines, sent_at: new Date().toISOString(), response: null, responded_at: null });
  return id;
}

/** Nothing was delivered: free the slot so the next run can try again. */
export async function releaseDoseReminder(id: string): Promise<void> {
  mem.delete(id);
  await db()?.from("dose_reminders").delete().eq("id", id).is("response", null);
}

export async function setDoseMessageId(id: string, waMessageId: string): Promise<void> {
  await db()?.from("dose_reminders").update({ wa_message_id: waMessageId }).eq("id", id);
}

export async function getDoseReminder(id: string): Promise<DoseRow | null> {
  const client = db();
  if (client) {
    const { data, error } = await client.from("dose_reminders").select("id, hospital_id, patient_id, dose_date, slot, medicines, sent_at, response, responded_at").eq("id", id).maybeSingle();
    if (!error) return (data as DoseRow | null) ?? mem.get(id) ?? null;
    missing(error.code);
  }
  return mem.get(id) ?? null;
}

/** Store the tap. The last tap wins (a family may correct "Not taken" to "Taken"). */
export async function answerDoseReminder(id: string, answer: DoseAnswer, now = new Date()): Promise<void> {
  const m = mem.get(id);
  if (m) Object.assign(m, { response: answer, responded_at: now.toISOString() });
  await db()?.from("dose_reminders").update({ response: answer, responded_at: now.toISOString() }).eq("id", id);
}

/** A patient's dose log, newest first (staff views read through their own client in queries.ts). */
export async function doseLogMemory(patientId: string): Promise<DoseRow[]> {
  return [...mem.values()].filter((r) => r.patient_id === patientId).sort((a, b) => b.sent_at.localeCompare(a.sent_at));
}

export function __resetDoseMemory(): void {
  mem.clear();
  g.__dsDoseTableMissing = false;
}
