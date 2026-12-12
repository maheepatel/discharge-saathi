import "server-only";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { log } from "@/lib/log";
import { detectEmergency } from "@/lib/triage/emergency";

// Incoming WhatsApp messages go through a queue (table `inbound_messages`,
// migration 0007) instead of being handled straight from the webhook:
// - Saved first, keyed by Meta's message id: a webhook retry or a second
//   server never handles the same message twice.
// - If OpenAI, Sarvam or the database is down, the message stays pending and
//   is retried with backoff (1 min → 6 h), so the family still gets an answer
//   once the service is back. If our own server is down, Meta keeps retrying
//   the webhook itself.
// - "Hi" sent 4 times, or the same START code scanned twice, within
//   10 minutes gets ONE reply. Emergency words are never skipped.
// The text is cleared once a message is handled. Demo mode, or a database
// without the table yet, runs the same queue in memory.

// A photo is kept in the audio_id column as "img:<media id>" (no schema change needed).
export type QueuedMessage = { id: string; fromE164: string; text?: string; audioId?: string; imageId?: string };
const IMG = "img:";

/** What the handler is told about this attempt. */
export type HandleCtx = {
  /** Last try: fall back to a polite reply instead of asking to retry. */
  final: boolean;
  /** Call before the first send or state change. After it, a failure is not retried (no double replies). */
  commit: () => void;
};
export type Handler = (msg: QueuedMessage, requestId: string, ctx: HandleCtx) => Promise<void>;

/** Thrown by the handler when a service is down and the message should be tried again later. */
export class RetryLater extends Error {
  constructor(readonly why: string) {
    super(`retry later: ${why}`);
    this.name = "RetryLater";
  }
}

export const MAX_ATTEMPTS = 6;
export const REPEAT_WINDOW_MS = 10 * 60 * 1000;
const STALE_LOCK_MS = 5 * 60 * 1000;
const BACKOFF_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000];

/** Wait before try number `attempt + 1`. */
export function backoffMs(attempt: number): number {
  return BACKOFF_MS[Math.min(Math.max(attempt, 1), BACKOFF_MS.length) - 1]!;
}

const GREETING =
  /^(hi+|hii+|hello+|helo|hey+|hlo|namaste|namaskar(a|am)?|vanakkam|good (morning|afternoon|evening)|ok|okay|start|नमस्ते|नमस्कार|हाय|हेलो|வணக்கம்|ನಮಸ್ಕಾರ|ಹಾಯ್)[\s!.?🙏👋]*$/iu;

/**
 * Messages that should be answered once per REPEAT_WINDOW_MS per phone:
 * greetings ("greet") and START codes ("start:<CODE>"). Everything else
 * (answers, voice notes, SUMMARY, STOP) is always handled.
 */
export function dedupeKeyOf(msg: Pick<QueuedMessage, "text" | "audioId" | "imageId">): string | null {
  if (msg.audioId || msg.imageId || !msg.text) return null;
  const t = msg.text.trim();
  const start = /^start\s+([A-Z0-9]{8})\b/i.exec(t);
  if (start?.[1]) return `start:${start[1].toUpperCase()}`;
  if (GREETING.test(t)) return "greet";
  return null;
}

type Status = "pending" | "processing" | "done" | "skipped" | "failed";
type Row = {
  wa_message_id: string;
  phone_e164: string;
  text_body: string | null;
  audio_id: string | null;
  dedupe_key: string | null;
  status: Status;
  attempts: number;
  next_attempt_at: string;
  locked_at: string | null;
  received_at: string;
  processed_at: string | null;
};

interface Store {
  insert(rows: Row[]): Promise<boolean>;
  due(limit: number, now: number): Promise<Row[]>;
  claim(row: Row, now: number): Promise<boolean>;
  finish(id: string, status: Status, patch: { next_attempt_at?: string; last_error?: string | null }): Promise<void>;
  /** Another message with this key from this phone was answered, or is being answered, recently. */
  repeated(row: Row, since: number): Promise<boolean>;
  prune(now: number): Promise<void>;
}

const iso = (ms: number) => new Date(ms).toISOString();
const isDue = (r: Row, now: number) =>
  (r.status === "pending" && Date.parse(r.next_attempt_at) <= now) ||
  (r.status === "processing" && r.locked_at !== null && Date.parse(r.locked_at) < now - STALE_LOCK_MS);

// ---------- memory (demo mode, or before migration 0007 is run) ----------
const g = globalThis as typeof globalThis & { __dsInbound?: Map<string, Row>; __dsInboundTableMissing?: boolean };
const mem = (g.__dsInbound ??= new Map());

const memoryStore: Store = {
  async insert(rows) {
    for (const r of rows) if (!mem.has(r.wa_message_id)) mem.set(r.wa_message_id, r);
    if (mem.size > 5000) for (const [k, r] of mem) if (r.status !== "pending" && r.status !== "processing") mem.delete(k);
    return true;
  },
  async due(limit, now) {
    // Copies, like rows read from a database, so claim() can compare states.
    return [...mem.values()]
      .filter((r) => isDue(r, now))
      .sort((a, b) => a.received_at.localeCompare(b.received_at))
      .slice(0, limit)
      .map((r) => ({ ...r }));
  },
  async claim(row, now) {
    const cur = mem.get(row.wa_message_id);
    if (!cur || cur.status !== row.status || cur.attempts !== row.attempts) return false;
    Object.assign(cur, { status: "processing", attempts: cur.attempts + 1, locked_at: iso(now) });
    return true;
  },
  async finish(id, status, patch) {
    const cur = mem.get(id);
    if (!cur) return;
    Object.assign(cur, { status, ...patch });
    if (status !== "pending") Object.assign(cur, { processed_at: iso(Date.now()), text_body: null, audio_id: null, locked_at: null });
  },
  async repeated(row, since) {
    for (const r of mem.values()) {
      if (r.wa_message_id === row.wa_message_id || r.phone_e164 !== row.phone_e164 || r.dedupe_key !== row.dedupe_key) continue;
      if (r.status === "done" && r.processed_at && Date.parse(r.processed_at) >= since) return true;
      // Only an OLDER copy in progress counts, so two copies never both skip.
      if (r.status === "processing" && r.locked_at && Date.parse(r.locked_at) >= since && r.received_at < row.received_at) return true;
    }
    return false;
  },
  async prune() {},
};

// ---------- Supabase ----------
const MISSING = new Set(["PGRST205", "42P01"]);

function noteError(code: string | undefined, op: string): void {
  if (code && MISSING.has(code)) {
    if (!g.__dsInboundTableMissing) log.warn("inbound_table_missing", { hint: "run supabase/migrations/0007_inbound_queue.sql" });
    g.__dsInboundTableMissing = true;
    return;
  }
  log.warn("inbound_queue_failed", { op, code: code ?? "unknown" });
}

function dbStore(): Store | null {
  if (env.DEMO_MODE || g.__dsInboundTableMissing) return null;
  const db = createSupabaseAdminClient();
  if (!db) return null;
  return {
    async insert(rows) {
      const { error } = await db.from("inbound_messages").upsert(rows, { onConflict: "wa_message_id", ignoreDuplicates: true });
      if (error) noteError(error.code, "insert");
      return !error;
    },
    async due(limit, now) {
      const { data, error } = await db
        .from("inbound_messages")
        .select("wa_message_id, phone_e164, text_body, audio_id, dedupe_key, status, attempts, next_attempt_at, locked_at, received_at, processed_at")
        .or(`and(status.eq.pending,next_attempt_at.lte.${iso(now)}),and(status.eq.processing,locked_at.lt.${iso(now - STALE_LOCK_MS)})`)
        .order("received_at", { ascending: true })
        .limit(limit);
      if (error) {
        noteError(error.code, "due");
        return [];
      }
      return (data ?? []) as Row[];
    },
    async claim(row, now) {
      // Optimistic lock: only one server moves this row from its current state.
      const { data, error } = await db
        .from("inbound_messages")
        .update({ status: "processing", attempts: row.attempts + 1, locked_at: iso(now) })
        .eq("wa_message_id", row.wa_message_id)
        .eq("status", row.status)
        .eq("attempts", row.attempts)
        .select("wa_message_id");
      if (error) noteError(error.code, "claim");
      return !error && (data?.length ?? 0) === 1;
    },
    async finish(id, status, patch) {
      const terminal = status !== "pending";
      const { error } = await db
        .from("inbound_messages")
        .update({
          status,
          ...patch,
          locked_at: null,
          ...(terminal ? { processed_at: new Date().toISOString(), text_body: null, audio_id: null } : {}),
        })
        .eq("wa_message_id", id);
      if (error) noteError(error.code, "finish");
    },
    async repeated(row, since) {
      const { data, error } = await db
        .from("inbound_messages")
        .select("wa_message_id")
        .eq("phone_e164", row.phone_e164)
        .eq("dedupe_key", row.dedupe_key!)
        .neq("wa_message_id", row.wa_message_id)
        // Only an OLDER copy in progress counts, so two copies never both skip.
        .or(`and(status.eq.done,processed_at.gte.${iso(since)}),and(status.eq.processing,locked_at.gte.${iso(since)},received_at.lt.${row.received_at})`)
        .limit(1);
      if (error) noteError(error.code, "repeated");
      return (data?.length ?? 0) > 0;
    },
    async prune(now) {
      const { error } = await db
        .from("inbound_messages")
        .delete()
        .in("status", ["done", "skipped", "failed"])
        .lt("received_at", iso(now - 7 * 86_400_000));
      if (error) noteError(error.code, "prune");
    },
  };
}

const store = (): Store => dbStore() ?? memoryStore;

/**
 * Save incoming messages before anything else. Returns false only when the
 * database is reachable-but-failing, so the webhook can answer 500 and Meta
 * retries the delivery later.
 */
export async function enqueue(msgs: QueuedMessage[]): Promise<boolean> {
  if (!msgs.length) return true;
  const t0 = Date.now();
  const rows: Row[] = msgs.map((m, i) => ({
    wa_message_id: m.id,
    phone_e164: m.fromE164,
    text_body: m.text ?? null,
    audio_id: m.imageId ? `${IMG}${m.imageId}` : (m.audioId ?? null),
    dedupe_key: dedupeKeyOf(m),
    status: "pending",
    attempts: 0,
    next_attempt_at: iso(t0),
    locked_at: null,
    // 1 ms apart keeps the order of a batch (and breaks ties for dedupe).
    received_at: iso(t0 + i),
    processed_at: null,
  }));
  const s = store();
  if (await s.insert(rows)) return true;
  // Table not created yet: keep working from memory, as before the queue.
  if (g.__dsInboundTableMissing) return memoryStore.insert(rows);
  return false;
}

export type DrainResult = { done: number; skipped: number; retry: number; failed: number };

/** Work through due messages (oldest first). Safe to call from several places at once. */
export async function drainInbound(handle: Handler, opts: { limit?: number; now?: () => number } = {}): Promise<DrainResult> {
  const clock = opts.now ?? Date.now;
  const result: DrainResult = { done: 0, skipped: 0, retry: 0, failed: 0 };
  if (env.MESSAGING_PAUSED) return result; // off switch: leave messages pending
  const s = store();
  const rows = await s.due(opts.limit ?? 20, clock());
  for (const row of rows) {
    if (!(await s.claim(row, clock()))) continue; // another server took it
    const attempts = row.attempts + 1;
    const requestId = crypto.randomUUID();

    // Same greeting / START code again within 10 minutes: answer once.
    if (row.dedupe_key && !detectEmergency(row.text_body ?? "").emergency && (await s.repeated(row, clock() - REPEAT_WINDOW_MS))) {
      await s.finish(row.wa_message_id, "skipped", { last_error: null });
      log.info("wa_repeat_skipped", { requestId, key: row.dedupe_key.startsWith("start:") ? "start" : row.dedupe_key });
      result.skipped += 1;
      continue;
    }

    let committed = false;
    const msg: QueuedMessage = {
      id: row.wa_message_id,
      fromE164: row.phone_e164,
      ...(row.text_body ? { text: row.text_body } : {}),
      ...(row.audio_id?.startsWith(IMG) ? { imageId: row.audio_id.slice(IMG.length) } : row.audio_id ? { audioId: row.audio_id } : {}),
    };
    try {
      await handle(msg, requestId, { final: attempts >= MAX_ATTEMPTS, commit: () => void (committed = true) });
      await s.finish(row.wa_message_id, "done", { last_error: null });
      result.done += 1;
    } catch (err) {
      const why = err instanceof RetryLater ? err.why : err instanceof Error ? err.name : "unknown";
      if (!committed && attempts < MAX_ATTEMPTS) {
        await s.finish(row.wa_message_id, "pending", { next_attempt_at: iso(clock() + backoffMs(attempts)), last_error: why.slice(0, 120) });
        log.warn("wa_retry_scheduled", { requestId, attempts, why });
        result.retry += 1;
      } else {
        // Already replied in part, or out of tries: never risk a double reply.
        await s.finish(row.wa_message_id, "failed", { last_error: why.slice(0, 120) });
        log.error("wa_handle_failed", { requestId, attempts, committed, why });
        result.failed += 1;
      }
    }
  }
  if (Math.random() < 0.05) await s.prune(clock());
  return result;
}

/** Tests only. */
export function __resetInboundMemory(): void {
  mem.clear();
  g.__dsInboundTableMissing = false;
}
