import "server-only";
import { env } from "@/lib/config/env";
import { SARVAM, type Language } from "@/lib/config/constants";
import { log } from "@/lib/log";

// Sarvam speech: Saaras speech-to-text (code-mixed Indian speech) and Bulbul
// text-to-speech. Both return null on any failure so the agent falls back to
// text, never silence.

/**
 * Speech to text that also says which language was spoken, so the agent can
 * answer in it (a Hindi chat where the family switches to Kannada). Asks
 * Sarvam to detect the language ("unknown"); if that fails, falls back to the
 * patient's saved language.
 */
export async function speechToTextDetect(audio: Uint8Array, mime: string, fallback: Language, requestId: string): Promise<{ text: string; lang: Language | null } | null> {
  const auto = await sttCall(audio, mime, "unknown", requestId);
  if (auto) return auto;
  const forced = await sttCall(audio, mime, fallback, requestId);
  return forced ? { text: forced.text, lang: null } : null;
}

export async function speechToText(audio: Uint8Array, mime: string, lang: Language, requestId: string): Promise<string | null> {
  return (await sttCall(audio, mime, lang, requestId))?.text ?? null;
}

const OURS: readonly string[] = ["hi-IN", "ta-IN", "kn-IN", "en-IN"];

async function sttCall(audio: Uint8Array, mime: string, lang: Language | "unknown", requestId: string): Promise<{ text: string; lang: Language | null } | null> {
  if (!env.SARVAM_API_KEY) return null;
  const form = new FormData();
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : "audio";
  form.append("file", new Blob([audio as BlobPart], { type: mime.split(";")[0] }), `note.${ext}`);
  form.append("model", SARVAM.sttModel);
  form.append("mode", SARVAM.sttMode);
  form.append("language_code", lang);
  try {
    const res = await fetch(`${SARVAM.baseUrl}/speech-to-text`, {
      method: "POST",
      headers: { "api-subscription-key": env.SARVAM_API_KEY },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    const json = (await res.json().catch(() => null)) as { transcript?: string; language_code?: string | null; error?: { message?: string } } | null;
    if (!res.ok || !json?.transcript) {
      log.warn("stt_failed", { requestId, status: res.status, error: json?.error?.message?.slice(0, 120) ?? "" });
      return null;
    }
    const text = json.transcript.trim();
    if (!text) return null;
    const detected = json.language_code && OURS.includes(json.language_code) ? (json.language_code as Language) : null;
    return { text, lang: detected };
  } catch {
    log.warn("stt_failed", { requestId, status: 0 });
    return null;
  }
}

/** Sarvam text-to-speech accepts up to 2,500 characters per request (about 3 minutes of speech). */
export const SARVAM_TTS_MAX = 2500;

/** Returns MP3 bytes (WhatsApp plays audio/mpeg), or null when this language has no voice yet. */
export async function textToSpeech(text: string, lang: Language, requestId: string): Promise<Uint8Array | null> {
  const speaker = SARVAM.speakers[lang];
  if (!env.SARVAM_API_KEY) {
    log.warn("tts_skipped", { requestId, reason: "SARVAM_API_KEY not set" });
    return null;
  }
  if (!speaker) {
    log.warn("tts_skipped", { requestId, reason: `no voice for ${lang}` });
    return null;
  }
  try {
    const res = await fetch(`${SARVAM.baseUrl}/text-to-speech`, {
      method: "POST",
      headers: { "api-subscription-key": env.SARVAM_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({
        text: text.slice(0, SARVAM_TTS_MAX), // Sarvam limit: 2,500 characters (about 3 minutes of speech) per request
        language_code: lang,
        target_language_code: lang,
        model: SARVAM.ttsModel,
        speaker,
        output_audio_codec: "mp3",
      }),
      signal: AbortSignal.timeout(90_000), // a 3-minute summary takes longer to generate
    });
    const json = (await res.json().catch(() => null)) as { audios?: string[]; error?: { message?: string } } | null;
    if (!res.ok || !json?.audios?.[0]) {
      log.warn("tts_failed", { requestId, status: res.status, error: json?.error?.message?.slice(0, 120) ?? "" });
      return null;
    }
    return new Uint8Array(Buffer.from(json.audios[0], "base64"));
  } catch {
    log.warn("tts_failed", { requestId, status: 0 });
    return null;
  }
}

/** Splits text into chunks of whole sentences, each at most `max` characters. */
export function sentenceChunks(text: string, max: number): string[] {
  const parts = text.match(/[^.!?।]+[.!?।]+|\S[^.!?।]*$/gu) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) {
    if (cur && (cur + " " + p).length > max) { out.push(cur); cur = ""; }
    cur = cur ? `${cur} ${p}` : p.slice(0, max);
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * English -> the family's language with Sarvam Translate (good with medical words).
 * Returns null on failure so the caller can fall back to the English text.
 */
export async function translateText(text: string, lang: Language, requestId: string, source: "en-IN" | "auto" = "en-IN"): Promise<string | null> {
  if (lang === "en-IN" && source === "en-IN") return text;
  if (!env.SARVAM_API_KEY) return null;
  const out: string[] = [];
  for (const chunk of sentenceChunks(text, 900)) {
    try {
      const res = await fetch(`${SARVAM.baseUrl}/translate`, {
        method: "POST",
        headers: { "api-subscription-key": env.SARVAM_API_KEY, "content-type": "application/json" },
        body: JSON.stringify({ input: chunk, source_language_code: source, target_language_code: lang, model: "sarvam-translate:v1" }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = (await res.json().catch(() => null)) as { translated_text?: string } | null;
      if (!res.ok || !json?.translated_text) {
        log.warn("translate_failed", { requestId, status: res.status });
        return null;
      }
      out.push(json.translated_text.trim());
    } catch {
      log.warn("translate_failed", { requestId, status: 0 });
      return null;
    }
  }
  return out.join(" ");
}
