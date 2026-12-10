import "server-only";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";

// Wispr Flow speech-to-text over its REST API (api-docs.wisprflow.ai,
// rest_api_transcribe). Called from our server only, so the org API key never
// reaches the browser. Audio: 16 kHz mono 16-bit WAV, base64, at most 6 minutes.
// Never throws; null means "could not transcribe".

const URL_WISPR = "https://platform-api.wisprflow.ai/api/v1/dash/api";

// Words Wispr may not know: dosing shorthand and common discharge medicines.
const DICTIONARY = [
  "OD", "BD", "TDS", "QID", "SOS", "HS", "LSCS", "OPD", "CBC", "ORS", "PM-JAY",
  "Paracetamol", "Pantoprazole", "Cefuroxime", "Amoxiclav", "Metronidazole", "Ondansetron",
  "Iron folic acid", "Calcium", "Diclofenac", "Ibuprofen", "Azithromycin", "Doxycycline", "Artesunate",
];

export async function wisprTranscribe(wav: Uint8Array, requestId: string, fetchImpl: typeof fetch = fetch): Promise<string | null> {
  const key = env.WISPR_API_KEY;
  if (!key) return null;
  try {
    const res = await fetchImpl(URL_WISPR, {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({
        audio: Buffer.from(wav).toString("base64"),
        // Doctors dictate in English with Hindi words mixed in.
        language: ["en", "hi"],
        context: { app: { name: "Discharge-Saathi", type: "other" }, dictionary_context: DICTIONARY },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const json = (await res.json().catch(() => null)) as { text?: string; total_time?: number } | null;
    if (!res.ok || typeof json?.text !== "string") {
      log.warn("wispr_failed", { requestId, status: res.status });
      return null;
    }
    log.info("wispr_done", { requestId, ms: json.total_time ?? 0, chars: json.text.length });
    return json.text.trim() || null;
  } catch {
    log.warn("wispr_failed", { requestId, status: 0 });
    return null;
  }
}

/** A real WAV file: "RIFF....WAVE". */
export function isWav(bytes: Uint8Array): boolean {
  const tag = (o: number) => String.fromCharCode(...bytes.subarray(o, o + 4));
  return bytes.length > 44 && tag(0) === "RIFF" && tag(8) === "WAVE";
}
