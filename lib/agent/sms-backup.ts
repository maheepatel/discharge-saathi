import "server-only";
import { env } from "@/lib/config/env";
import { sendSms } from "@/lib/channels/sms";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { log } from "@/lib/log";

// SMS backup for WhatsApp reminders (medicines, doctor visit).
//
// 1) WhatsApp refuses the message (24-hour window closed, number not on
//    WhatsApp, Meta down): the caller sends the SMS at once (sendWithBackup).
// 2) WhatsApp accepts it but the phone never gets it (switched off, no data):
//    we remember it here; Meta's status webhook marks it delivered; anything
//    still undelivered after 2 hours gets the SMS (sweepUndelivered).
//
// Table: outbound_sms_backup (migration 0009). Without it (or in demo mode)
// a per-server memory map keeps the same behaviour until a redeploy.

export const SMS_BACKUP_AFTER_MS = 2 * 60 * 60 * 1000;
const KEEP_MS = 7 * 86_400_000;

type Pending = { phone: string; sms: string; sentAt: number; delivered: boolean; smsSent: boolean };
const g = globalThis as typeof globalThis & { __dsSmsBackup?: Map<string, Pending>; __dsSmsTableMissing?: boolean };
const mem = (g.__dsSmsBackup ??= new Map());

function db() {
  if (env.DEMO_MODE || g.__dsSmsTableMissing) return null;
  return createSupabaseAdminClient();
}

function noteMissing(code: string | undefined): void {
  if (code === "PGRST205" || code === "42P01") {
    if (!g.__dsSmsTableMissing) log.warn("sms_backup_table_missing", { hint: "run supabase/migrations/0009_sms_backup.sql" });
    g.__dsSmsTableMissing = true;
  }
}

/** Remember a WhatsApp reminder that Meta accepted, with its SMS version. */
export async function trackForBackup(waMessageId: string, phone: string, sms: string, now = Date.now()): Promise<void> {
  const text = sms.slice(0, 480);
  const client = db();
  if (client) {
    const { error } = await client
      .from("outbound_sms_backup")
      .insert({ wa_message_id: waMessageId, phone_e164: phone, sms_text: text, sent_at: new Date(now).toISOString() });
    if (!error) return;
    noteMissing(error.code);
  }
  mem.set(waMessageId, { phone, sms: text, sentAt: now, delivered: false, smsSent: false });
}

/** Meta status webhook: "delivered" or "read" → no SMS needed. "failed" → SMS now. */
export async function onWhatsAppStatus(waMessageId: string, status: string, requestId: string): Promise<void> {
  if (status === "delivered" || status === "read") {
    const m = mem.get(waMessageId);
    if (m) m.delivered = true;
    await db()?.from("outbound_sms_backup").update({ delivered_at: new Date().toISOString() }).eq("wa_message_id", waMessageId).is("delivered_at", null);
    return;
  }
  if (status !== "failed") return;
  const claimed = await claim(waMessageId);
  if (claimed && (await sendSms(claimed.phone, claimed.sms, requestId))) log.info("sms_backup_sent", { requestId, why: "wa_failed" });
}

async function claim(waMessageId: string): Promise<{ phone: string; sms: string } | null> {
  const m = mem.get(waMessageId);
  if (m && !m.smsSent && !m.delivered) {
    m.smsSent = true;
    return { phone: m.phone, sms: m.sms };
  }
  const client = db();
  if (!client) return null;
  const { data } = await client
    .from("outbound_sms_backup")
    .update({ sms_sent_at: new Date().toISOString() })
    .eq("wa_message_id", waMessageId)
    .is("sms_sent_at", null)
    .is("delivered_at", null)
    .select("phone_e164, sms_text")
    .maybeSingle();
  return data ? { phone: data.phone_e164 as string, sms: data.sms_text as string } : null;
}

/** Undelivered for 2 hours → SMS. Runs from the escalation sweep (scheduler, WhatsApp traffic, dashboard). */
export async function sweepUndelivered(requestId: string, now = Date.now()): Promise<number> {
  let sent = 0;
  for (const [id, m] of mem) {
    if (now - m.sentAt > KEEP_MS) mem.delete(id);
    else if (!m.delivered && !m.smsSent && now - m.sentAt >= SMS_BACKUP_AFTER_MS) {
      m.smsSent = true;
      if (await sendSms(m.phone, m.sms, requestId)) sent += 1;
    }
  }
  const client = db();
  if (client) {
    const cutoff = new Date(now - SMS_BACKUP_AFTER_MS).toISOString();
    // Claim first (sms_sent_at null → now) so two sweeps never send twice.
    const { data, error } = await client
      .from("outbound_sms_backup")
      .update({ sms_sent_at: new Date(now).toISOString() })
      .is("delivered_at", null)
      .is("sms_sent_at", null)
      .lte("sent_at", cutoff)
      .select("phone_e164, sms_text")
      .limit(200);
    if (error) noteMissing(error.code);
    for (const r of data ?? []) if (await sendSms(r.phone_e164 as string, r.sms_text as string, requestId)) sent += 1;
    await client.from("outbound_sms_backup").delete().lte("sent_at", new Date(now - KEEP_MS).toISOString());
  }
  if (sent) log.info("sms_backup_sent", { requestId, why: "undelivered_2h", count: sent });
  return sent;
}

export function __resetSmsBackupMemory(): void {
  mem.clear();
}
