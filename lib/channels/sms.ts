import "server-only";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";

// SMS fallback for emergencies and escalations, when WhatsApp can't deliver.
// Provider: Twilio (simple REST, works with an Indian number for testing).
// ⚠️ Live SMS to Indian numbers at scale needs DLT registration (TRAI) of the
// sender ID and templates; for production use a DLT-registered provider such
// as MSG91 or Twilio with a registered entity. Without keys this only logs.

export async function sendSms(toE164: string, text: string, requestId: string): Promise<boolean> {
  if (env.MESSAGING_PAUSED) return false; // off switch
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_FROM_NUMBER;
  if (!sid || !token || !from) {
    log.warn("sms_not_configured", { requestId });
    return false;
  }
  const body = new URLSearchParams({ To: toE164, From: from, Body: text.slice(0, 600) });
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: "POST",
      headers: {
        authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) log.error("sms_failed", { requestId, status: res.status });
    else log.info("sms_sent", { requestId });
    return res.ok;
  } catch {
    log.error("sms_failed", { requestId, status: 0 });
    return false;
  }
}
