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

// Meta error codes worth naming in the logs (no message text, no phone).
const META_HINTS: Record<number, string> = {
  131030: "recipient not in the test number's allowed list: add a real business number (docs/GO_LIVE.md)",
  131047: "24-hour window closed: needs an approved template; SMS backup used",
  131026: "phone has no WhatsApp or can't receive",
  190: "access token expired: create a permanent system-user token",
};

/** Meta's error code from a failed Graph response, for logs and fallbacks. */
export function metaErrorCode(json: unknown): number | null {
  const code = (json as { error?: { code?: unknown } } | null)?.error?.code;
  return typeof code === "number" ? code : null;
}

function logSendFailure(requestId: string, status: number, json: unknown, kind: string): void {
  const code = metaErrorCode(json);
  log.error("wa_send_failed", { requestId, status, kind, metaCode: code ?? "none", hint: (code && META_HINTS[code]) || "" });
}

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
  return (await sendTextTracked(toE164, text, requestId)).ok;
}

/** Like sendText, plus Meta's message id (to watch for "delivered") and error code. */
export async function sendTextTracked(
  toE164: string,
  text: string,
  requestId: string,
): Promise<{ ok: boolean; id: string | null; metaCode: number | null }> {
  if (env.MESSAGING_PAUSED) return { ok: false, id: null, metaCode: null }; // off switch
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "text",
    text: { body: text.slice(0, 4096), preview_url: false },
  });
  if (!r.ok) logSendFailure(requestId, r.status, r.json, "text");
  const id = (r.json as { messages?: { id?: unknown }[] } | null)?.messages?.[0]?.id;
  return { ok: r.ok, id: typeof id === "string" ? id : null, metaCode: r.ok ? null : metaErrorCode(r.json) };
}

type Sent = { ok: boolean; id: string | null; metaCode: number | null };

function sentResult(r: { ok: boolean; status: number; json: unknown }, requestId: string, kind: string): Sent {
  if (!r.ok) logSendFailure(requestId, r.status, r.json, kind);
  const id = (r.json as { messages?: { id?: unknown }[] } | null)?.messages?.[0]?.id;
  return { ok: r.ok, id: typeof id === "string" ? id : null, metaCode: r.ok ? null : metaErrorCode(r.json) };
}

/**
 * A message with up to 3 tap buttons (e.g. "Taken" / "Not taken"). The tap
 * comes back to the webhook with the button's id. Free-form, so only inside
 * the 24 h window; outside it use sendTemplateTracked.
 */
export async function sendButtonsTracked(
  toE164: string,
  body: string,
  buttons: { id: string; title: string }[],
  requestId: string,
): Promise<Sent> {
  if (env.MESSAGING_PAUSED) return { ok: false, id: null, metaCode: null };
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: body.slice(0, 1024) },
      action: { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id.slice(0, 256), title: b.title.slice(0, 20) } })) },
    },
  });
  return sentResult(r, requestId, "buttons");
}

/** A tap-to-pick list (up to 10 rows), e.g. free appointment times. Inside the 24 h window. */
export async function sendListTracked(
  toE164: string,
  body: string,
  buttonLabel: string,
  rows: { id: string; title: string; description?: string }[],
  requestId: string,
): Promise<Sent> {
  if (env.MESSAGING_PAUSED) return { ok: false, id: null, metaCode: null };
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: body.slice(0, 1024) },
      action: {
        button: buttonLabel.slice(0, 20),
        sections: [{ title: buttonLabel.slice(0, 24), rows: rows.slice(0, 10).map((x) => ({ id: x.id.slice(0, 200), title: x.title.slice(0, 24), ...(x.description ? { description: x.description.slice(0, 72) } : {}) })) }],
      },
    },
  });
  return sentResult(r, requestId, "list");
}

/**
 * An approved template (works outside the 24 h window). Body variables fill
 * {{1}}, {{2}}...; each quick-reply button gets a payload that comes back on
 * tap. Meta forbids new lines and tabs inside variables, so they are flattened.
 */
export async function sendTemplateTracked(
  toE164: string,
  name: string,
  languageCode: string,
  bodyParams: string[],
  buttonPayloads: string[],
  requestId: string,
): Promise<Sent> {
  if (env.MESSAGING_PAUSED) return { ok: false, id: null, metaCode: null };
  const flat = (t: string) => t.replace(/[\n\t]+/g, " ").replace(/ {4,}/g, "   ").slice(0, 1000);
  const r = await post(`${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    messaging_product: "whatsapp",
    to: toE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name,
      language: { code: languageCode },
      components: [
        { type: "body", parameters: bodyParams.map((t) => ({ type: "text", text: flat(t) })) },
        ...buttonPayloads.map((payload, index) => ({ type: "button", sub_type: "quick_reply", index: String(index), parameters: [{ type: "payload", payload }] })),
      ],
    },
  });
  return sentResult(r, requestId, "template");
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
  if (!r.ok) logSendFailure(requestId, r.status, r.json, "audio");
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
