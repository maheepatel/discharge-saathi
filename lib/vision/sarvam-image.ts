import "server-only";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";
import { sarvamParse, type OcrLanguage } from "@/lib/ocr/sarvam-vision";
import { parsePhotoRead, PHOTO_PROMPT, type PhotoRead } from "@/lib/vision/medicine-photo";

// Two Sarvam calls on the same photo, at the same time:
//  1. Image chat (Sarvam Model API, model "gemma4", POST /v2/chat/completions):
//     what is in the photo (strip / box / loose tablet) and the printed names.
//  2. Sarvam Vision (Document AI parse job): the printed text itself, which is
//     better at small and Indian-language print.
// Either one is enough; both failing means "please send a clearer photo".
// The photo is held in memory only for these calls and never stored.

const CHAT_URL = "https://api.sarvam.ai/v2/chat/completions";
const MAX_BYTES = 5 * 1024 * 1024;

export type PhotoReading = { read: PhotoRead; ocrText: string; engines: string[] };

async function chatRead(bytes: Uint8Array, mime: string, requestId: string, fetchImpl: typeof fetch): Promise<PhotoRead | null> {
  const dataUri = `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
  try {
    const res = await fetchImpl(CHAT_URL, {
      method: "POST",
      headers: { "api-subscription-key": env.SARVAM_API_KEY!, "content-type": "application/json" },
      body: JSON.stringify({
        model: env.SARVAM_VISION_CHAT_MODEL,
        temperature: 0,
        max_tokens: 400,
        messages: [{ role: "user", content: [{ type: "text", text: PHOTO_PROMPT }, { type: "image_url", image_url: { url: dataUri } }] }],
      }),
      signal: AbortSignal.timeout(25_000),
    });
    const json = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
    if (!res.ok) {
      log.warn("sarvam_image_chat_failed", { requestId, status: res.status });
      return null;
    }
    return parsePhotoRead(json?.choices?.[0]?.message?.content ?? "");
  } catch {
    log.warn("sarvam_image_chat_failed", { requestId, status: 0 });
    return null;
  }
}

export async function readMedicinePhoto(bytes: Uint8Array, mime: string, lang: OcrLanguage, requestId: string, fetchImpl: typeof fetch = fetch): Promise<PhotoReading | null> {
  if (!env.SARVAM_API_KEY || bytes.byteLength > MAX_BYTES) return null;
  const type = /png/i.test(mime) ? "image/png" : "image/jpeg";
  const [chat, ocr] = await Promise.all([
    chatRead(bytes, type, requestId, fetchImpl),
    sarvamParse({ bytes, mediaType: type, fileName: type === "image/png" ? "photo.png" : "photo.jpg" }, { apiKey: env.SARVAM_API_KEY, language: lang, fetchImpl, timeoutMs: 40_000 }).catch(() => ({ ok: false as const, reason: "api_error" as const })),
  ]);
  const ocrText = ocr.ok ? ocr.text.slice(0, 4000) : "";
  log.info("medicine_photo_read", { requestId, chat: Boolean(chat), ocr: ocr.ok, names: chat?.names.length ?? 0 });
  if (!chat && !ocrText) return null;
  const read: PhotoRead = chat ?? { is_medicine: Boolean(ocrText), kind: "other", names: [], strengths: [], readable: Boolean(ocrText) };
  return { read, ocrText, engines: [chat ? "sarvam-image-chat" : null, ocr.ok ? "sarvam-vision" : null].filter((x): x is string => Boolean(x)) };
}
