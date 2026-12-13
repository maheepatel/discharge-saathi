import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";

// Emergency phone calls through Twilio Voice: rings any phone, needs no
// internet or app, and wakes a sleeping nurse in a way an SMS can't.
// The call reads the alert twice and asks the listener to press 1; pressing 1
// hits /api/voice/ack, which marks the flag acknowledged and stops more calls.
// Without Twilio keys this only logs (same as SMS).

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** Public base URL for Twilio's callback, or null (the call still rings, without "press 1"). */
export function publicBaseUrl(): string | null {
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : null;
}

function ackKey(): string | null {
  return env.TWILIO_AUTH_TOKEN ?? null;
}

/** A short signature so only our own call can acknowledge this flag. */
export function ackToken(flagId: string): string | null {
  const key = ackKey();
  return key ? createHmac("sha256", key).update(`ack:${flagId}`).digest("base64url").slice(0, 32) : null;
}

export function ackTokenOk(flagId: string, token: string): boolean {
  const want = ackToken(flagId);
  if (!want || token.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(token));
}

/** The TwiML for an alert call. Exported for tests. */
export function alertTwiml(message: string, ackUrl: string | null): string {
  const say = `<Say voice="Polly.Aditi" language="en-IN">${xml(message)}</Say>`;
  const ask = ackUrl ? `<Say voice="Polly.Aditi" language="en-IN">Press 1 if you will call the family now.</Say>` : "";
  const gather = ackUrl
    ? `<Gather numDigits="1" timeout="6" action="${xml(ackUrl)}" method="POST">${say}${ask}</Gather>`
    : say;
  // Twice, in case the first is missed while picking up.
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Pause length="1"/>${gather}${gather}<Say voice="Polly.Aditi" language="en-IN">Open the Discharge Saathi dashboard. Goodbye.</Say></Response>`;
}

export async function placeAlertCall(toE164: string, message: string, flagId: string | null, requestId: string): Promise<boolean> {
  if (env.MESSAGING_PAUSED) return false;
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_VOICE_FROM ?? env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    log.warn("call_not_configured", { requestId });
    return false;
  }
  const base = publicBaseUrl();
  const t = flagId ? ackToken(flagId) : null;
  const ackUrl = base && flagId && t ? `${base}/api/voice/ack?f=${encodeURIComponent(flagId)}&t=${t}` : null;
  const body = new URLSearchParams({ To: toE164, From: from, Twiml: alertTwiml(message.slice(0, 400), ackUrl), Timeout: "30" });
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) log.error("call_failed", { requestId, status: res.status });
    else log.info("call_placed", { requestId });
    return res.ok;
  } catch {
    log.error("call_failed", { requestId, status: 0 });
    return false;
  }
}
