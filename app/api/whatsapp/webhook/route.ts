import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { env } from "@/lib/config/env";
import { WebhookSchema, handleInbound, type Inbound } from "@/lib/agent/whatsapp-agent";
import { drainInbound, enqueue } from "@/lib/agent/inbound-queue";
import { verifyWhatsAppSignature } from "@/lib/channels/whatsapp-signature";
import { waIdToE164 } from "@/lib/channels/whatsapp";
import { clientIp } from "@/lib/http/client-ip";
import { rateLimit } from "@/lib/http/rate-limit";
import { log } from "@/lib/log";
import { escalateAllOverdue } from "@/lib/flags/flags";
import { onWhatsAppStatus, sweepUndelivered } from "@/lib/agent/sms-backup";

const g = globalThis as typeof globalThis & { __dsLastSweep?: number };
async function sweepEscalations(): Promise<void> {
  const now = Date.now();
  if (now - (g.__dsLastSweep ?? 0) < 60_000) return;
  g.__dsLastSweep = now;
  const requestId = crypto.randomUUID();
  await escalateAllOverdue(requestId).catch(() => log.error("wa_escalation_sweep_failed", {}));
  await sweepUndelivered(requestId).catch(() => log.error("sms_backup_sweep_failed", {}));
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Meta's one-time handshake when you save the webhook URL.
export function GET(req: Request) {
  const u = new URL(req.url);
  const token = u.searchParams.get("hub.verify_token") ?? "";
  if (u.searchParams.get("hub.mode") === "subscribe" && env.WHATSAPP_VERIFY_TOKEN && same(token, env.WHATSAPP_VERIFY_TOKEN)) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

// Inbound messages. Signature over the RAW body first (T1). Each message is
// saved to the inbound queue before we answer 200; the slow work (speech, AI,
// replies) runs after the response and is retried if a service is down.
export async function POST(req: Request) {
  try {
    rateLimit("webhook", clientIp(req.headers));
  } catch {
    return new Response("Too many requests", { status: 429 });
  }
  const raw = await req.text();
  if (raw.length > 1024 * 1024) return new Response("Too large", { status: 413 });
  if (!verifyWhatsAppSignature(raw, req.headers.get("x-hub-signature-256"), env.WHATSAPP_APP_SECRET)) {
    log.warn("wa_bad_signature", {});
    return new Response("Invalid signature", { status: 401 });
  }
  let payload;
  try {
    payload = WebhookSchema.parse(JSON.parse(raw));
  } catch {
    return new Response("ok", { status: 200 }); // not ours to retry; drop quietly
  }
  const inbound: Inbound[] = [];
  const statuses: { id: string; status: string }[] = [];
  for (const e of payload.entry)
    for (const c of e.changes) {
      if (c.value.metadata && c.value.metadata.phone_number_id !== env.WHATSAPP_PHONE_NUMBER_ID) continue;
      for (const st of c.value.statuses ?? []) statuses.push(st);
      for (const m of c.value.messages ?? []) {
        if (m.type === "text" && m.text) inbound.push({ id: m.id, fromE164: waIdToE164(m.from), text: m.text.body });
        else if ((m.type === "audio" || m.type === "voice") && m.audio) inbound.push({ id: m.id, fromE164: waIdToE164(m.from), audioId: m.audio.id });
        // Photo (a tablet strip or box): the caption, if any, is the question.
        else if (m.type === "image" && m.image) inbound.push({ id: m.id, fromE164: waIdToE164(m.from), imageId: m.image.id, ...(m.image.caption ? { text: m.image.caption } : {}) });
        // Button taps (reminders, appointment times): the button's own id goes through as the text.
        else if (m.type === "interactive" && (m.interactive?.button_reply || m.interactive?.list_reply))
          inbound.push({ id: m.id, fromE164: waIdToE164(m.from), text: (m.interactive.button_reply ?? m.interactive.list_reply)!.id });
        else if (m.type === "button" && m.button) inbound.push({ id: m.id, fromE164: waIdToE164(m.from), text: m.button.payload ?? m.button.text ?? "" });
      }
    }
  // Database down: answer 500 so Meta delivers the webhook again later
  // (Meta keeps retrying for days), instead of losing the message.
  if (!(await enqueue(inbound))) return new Response("Try again", { status: 503 });

  // Handle these (and any earlier message whose retry is due) after answering.
  after(async () => {
    // Delivered / read / failed receipts: cancel or send the SMS backup.
    for (const st of statuses) await onWhatsAppStatus(st.id, st.status, crypto.randomUUID()).catch(() => undefined);
    const r = await drainInbound(handleInbound);
    if (r.retry || r.failed || r.skipped) log.info("wa_queue_drained", r);
    // Any WhatsApp traffic also sweeps overdue red flags (at most once a minute per server).
    await sweepEscalations();
  });
  return new Response("ok", { status: 200 });
}
