import "server-only";
import type { Conversation } from "@/lib/agent/checkin-agent";
import type { TeachState } from "@/lib/agent/teach-back";
import type { CheckinAnswers, Level } from "@/lib/triage/types";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { demoStore } from "@/lib/demo/store";
import { log } from "@/lib/log";

// Where each family is in a WhatsApp check-in (answers so far, how many times
// we asked, whether it finished) and when the LANGUAGE menu was sent. Saved in
// Supabase (table `conversations`, migration 0006) so a redeploy or a second
// server never loses a half-done check-in. Message text and voice are never
// stored here. Demo mode, or a database without the table yet, keeps it in
// memory exactly as before.

type Row = { answers: CheckinAnswers; asks: number; started_at: string; done: boolean; lang_menu_at: string | null };

const g = globalThis as typeof globalThis & { __dsConvos?: Map<string, Conversation>; __dsLangMenu?: Map<string, number>; __dsConvoTableMissing?: boolean };
const memConvos = (g.__dsConvos ??= new Map());
const memMenu = (g.__dsLangMenu ??= new Map());

// PostgREST "table not in schema cache" / Postgres "undefined table".
const MISSING = new Set(["PGRST205", "42P01"]);

function db() {
  if (env.DEMO_MODE || g.__dsConvoTableMissing) return null;
  return createSupabaseAdminClient();
}

function noteError(code: string | undefined, op: string): void {
  if (code && MISSING.has(code)) {
    if (!g.__dsConvoTableMissing) log.warn("convo_table_missing", { hint: "run supabase/migrations/0006_conversations.sql" });
    g.__dsConvoTableMissing = true;
    return;
  }
  log.warn("convo_store_failed", { op, code: code ?? "unknown" });
}

async function readRow(patientId: string): Promise<Row | null | undefined> {
  const client = db();
  if (!client) return undefined;
  const { data, error } = await client
    .from("conversations")
    .select("answers, asks, started_at, done, lang_menu_at")
    .eq("patient_id", patientId)
    .maybeSingle();
  if (error) {
    noteError(error.code, "read");
    return undefined;
  }
  return (data as Row | null) ?? null;
}

async function upsert(patientId: string, patch: Partial<Row>): Promise<boolean> {
  const client = db();
  if (!client) return false;
  const { error } = await client
    .from("conversations")
    .upsert({ patient_id: patientId, ...patch, updated_at: new Date().toISOString() }, { onConflict: "patient_id" });
  if (error) noteError(error.code, "write");
  return !error;
}

export async function getConvo(patientId: string): Promise<Conversation | undefined> {
  const row = await readRow(patientId);
  if (row === undefined) return memConvos.get(patientId);
  if (row === null) return undefined;
  return { answers: row.answers ?? {}, asks: row.asks, startedAt: Date.parse(row.started_at), done: row.done };
}

export async function saveConvo(patientId: string, c: Conversation): Promise<void> {
  memConvos.set(patientId, c);
  await upsert(patientId, { answers: c.answers, asks: c.asks, started_at: new Date(c.startedAt).toISOString(), done: c.done });
}

// Teach-back quiz state. Read and written on its own so a database that has
// not run migration 0008 yet (no `teach` column) only loses this, in memory.
const memTeach = ((globalThis as typeof globalThis & { __dsTeach?: Map<string, TeachState> }).__dsTeach ??= new Map());

export async function getTeach(patientId: string): Promise<TeachState | undefined> {
  const client = db();
  if (!client) return memTeach.get(patientId);
  const { data, error } = await client.from("conversations").select("teach").eq("patient_id", patientId).maybeSingle();
  if (error) return memTeach.get(patientId);
  return (data?.teach as TeachState | null | undefined) ?? memTeach.get(patientId);
}

export async function saveTeach(patientId: string, t: TeachState): Promise<void> {
  memTeach.set(patientId, t);
  const client = db();
  if (!client) return;
  const { error } = await client
    .from("conversations")
    .upsert({ patient_id: patientId, teach: t, updated_at: new Date().toISOString() }, { onConflict: "patient_id" });
  if (error) log.warn("teach_store_failed", { code: error.code ?? "unknown", hint: "run supabase/migrations/0008_checkin_days.sql" });
}

/** When the LANGUAGE menu was last sent (0 = never). */
export async function getLangMenuAt(patientId: string): Promise<number> {
  const row = await readRow(patientId);
  if (row === undefined) return memMenu.get(patientId) ?? 0;
  return row?.lang_menu_at ? Date.parse(row.lang_menu_at) : 0;
}

export async function setLangMenuAt(patientId: string, at: number | null): Promise<void> {
  if (at === null) memMenu.delete(patientId);
  else memMenu.set(patientId, at);
  const existing = await readRow(patientId);
  if (existing === undefined) return;
  // A new row needs the conversation columns too: start it as an empty, finished check-in.
  const base = existing ? {} : { answers: {}, asks: 0, started_at: new Date().toISOString(), done: true };
  await upsert(patientId, { ...base, lang_menu_at: at === null ? null : new Date(at).toISOString() });
}

/** The answers of the last finished check-in, for "two check-ins running" rules. */
export async function lastCompletedAnswers(patientId: string): Promise<CheckinAnswers | undefined> {
  if (env.DEMO_MODE) {
    const done = demoStore().checkins.filter((c) => c.patient_id === patientId && c.completed_at && c.answers).at(-1);
    return (done?.answers as CheckinAnswers | undefined) ?? undefined;
  }
  const client = createSupabaseAdminClient();
  if (!client) return undefined;
  const { data, error } = await client
    .from("checkins")
    .select("answers")
    .eq("patient_id", patientId)
    .not("completed_at", "is", null)
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return undefined;
  return (data.answers as CheckinAnswers | null) ?? undefined;
}

/**
 * A finished WhatsApp check-in: write its answers and colour onto the open
 * day-3/6/9/12/15 check-in row (if one was sent), so the dashboard shows it.
 * Returns that row's id for the flag, or null.
 */
export async function completeOpenCheckin(patientId: string, answers: CheckinAnswers, level: Level): Promise<string | null> {
  const now = new Date().toISOString();
  if (env.DEMO_MODE) {
    const open = demoStore().checkins.filter((c) => c.patient_id === patientId).at(-1);
    if (open && !open.completed_at) Object.assign(open, { answers, completed_at: now });
    return open?.id ?? null;
  }
  const client = createSupabaseAdminClient();
  if (!client) return null;
  const { data: open } = await client
    .from("checkins")
    .select("id")
    .eq("patient_id", patientId)
    .is("completed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!open) return null;
  const { error } = await client.from("checkins").update({ answers, level, completed_at: now }).eq("id", open.id).is("completed_at", null);
  if (error) {
    log.warn("checkin_complete_failed", { code: error.code ?? "unknown" });
    return null;
  }
  return open.id as string;
}
