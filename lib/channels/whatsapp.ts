import "server-only";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";

// Meta WhatsApp Cloud API (Graph). Text, audio, media download/upload.
// Free-form messages work inside the 24 h window after the family writes;
// outside it Meta requires an approved template (see GO_LIVE §6f).

const GRAPH = "https://graph.facebook.com/v21.0";

function auth(): Record<string, string> {
  if (!env.WHATSAPP_ACCESS_TOKEN) throw new Error("WhatsApp is not configured");
  return { authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` };
}

/** "919876543210" (Meta's wa_id) → "+919876543210". */
export const waIdToE164 = (waId: string) => `+${waId.replace(/\D/g, "")}`;

async function post(path: string, body: unknown): Promise<{ ok: boolean; status: number; json: unknown }> {
  const res = await fetch(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { ...auth(), "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  return { ok: res.ok, status: res.status, json: await res.json().catch(() => null) };
}

export async function sendText(toE164: string, text: string, requestId: string): Promise<boolean> {
  if (env.MESSAGING_PAUSED) return false; // off switch
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "text",
    text: { body: text.slice(0, 4096), preview_url: false },
  });
  if (!r.ok) log.error("wa_send_failed", { requestId, status: r.status, kind: "text" });
  return r.ok;
}

export async function sendAudio(toE164: string, audio: Uint8Array, mime: string, requestId: string): Promise<boolean> {
  if (env.MESSAGING_PAUSED) return false; // off switch
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mime);
  form.append("file", new Blob([audio as BlobPart], { type: mime }), mime === "audio/mpeg" ? "reply.mp3" : "reply.ogg");
  const up = await fetch(`${GRAPH}/${env.WHATSAPP_PHONE_NUMBER_ID}/media`, {
    method: "POST",
    headers: auth(),
    body: form,
    signal: AbortSignal.timeout(20_000),
  });
  const media = (await up.json().catch(() => null)) as { id?: string } | null;
  if (!up.ok || !media?.id) {
    log.error("wa_media_upload_failed", { requestId, status: up.status });
    return false;
  }
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "audio",
    audio: { id: media.id },
  });
  if (!r.ok) log.error("wa_send_failed", { requestId, status: r.status, kind: "audio" });
  return r.ok;
}

/** Downloads an inbound voice note (two steps: media URL, then bytes). Capped at 5 MB. */
export async function downloadMedia(mediaId: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const meta = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: auth(), signal: AbortSignal.timeout(10_000) });
  const info = (await meta.json().catch(() => null)) as { url?: string; mime_type?: string; file_size?: number } | null;
  if (!meta.ok || !info?.url || (info.file_size ?? 0) > 5 * 1024 * 1024) return null;
  // Only follow Meta's own CDN (no SSRF through a crafted payload).
  const host = new URL(info.url).hostname;
  if (!/(^|\.)(fbsbx\.com|whatsapp\.net|facebook\.com|fbcdn\.net)$/.test(host)) return null;
  const file = await fetch(info.url, { headers: auth(), signal: AbortSignal.timeout(20_000) });
  if (!file.ok) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > 5 * 1024 * 1024) return null;
  return { bytes, mime: info.mime_type ?? "audio/ogg" };
}
