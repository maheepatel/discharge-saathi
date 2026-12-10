import { env } from "@/lib/config/env";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { isWav, wisprTranscribe } from "@/lib/speech/wispr";

// Wispr Flow inside the website: the browser records the doctor (16 kHz WAV)
// and sends it here; we call Wispr with the server-side key and return the
// words, which fill the dictation box. No desktop app needed. The audio is
// not stored or logged.
const MAX_BYTES = 4 * 1024 * 1024; // ~2 minutes; Vercel's body limit is 4.5 MB

export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("ai", staff.userId);
  if (!env.WISPR_API_KEY) throw new HttpError(503, "Wispr Flow isn't set up on this server. Add WISPR_API_KEY, or use the Wispr Flow desktop app.");

  const declared = Number(req.headers.get("content-length") ?? "NaN");
  if (!Number.isFinite(declared)) throw new HttpError(411, "Content-Length is required.");
  if (declared > MAX_BYTES) throw new HttpError(413, "The recording is too long. Keep it under 2 minutes, or record in two parts.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > MAX_BYTES) throw new HttpError(413, "The recording is too long.");
  if (!isWav(bytes)) throw new HttpError(415, "Send the recording as a WAV file.");

  const text = await wisprTranscribe(bytes, requestId);
  if (!text) throw new HttpError(502, "Wispr couldn't hear that. Try again, a little closer to the microphone.");
  return Response.json({ text: stripAadhaar(text) }, { headers: { "cache-control": "no-store" } });
});
