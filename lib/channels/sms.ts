import "server-only";
import { env } from "@/lib/config/env";
import { log } from "@/lib/log";

// SMS fallback for emergencies and escalations, when WhatsApp can't deliver.
// Two providers, picked by which keys are set:
//  1. SMS Gateway for Android (free, open source, Apache-2.0: docs.sms-gate.app).
//     The hospital's own Android phone sends the SMS from its own SIM, so an
//     ordinary Indian SIM plan (free SMS/day) is the only cost and no DLT sender
//     ID is needed for person-to-person volumes. Preferred when configured.
//  2. Twilio (paid account needed: the free trial locks custom message text).
// Without either, this only logs. Messages are short and carry a first name
// only (no diagnosis), since they pass through the provider's servers.

const SMSGATE_URL = "https://api.sms-gate.app/3rdparty/v1";

export function smsProvider(): "smsgate" | "twilio" | null {
  if (env.SMSGATE_USERNAME && env.SMSGATE_PASSWORD) return "smsgate";
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER) return "twilio";
  return null;
}

async function viaSmsGate(to: string, text: string, requestId: string): Promise<boolean> {
  const auth = `Basic ${Buffer.from(`${env.SMSGATE_USERNAME}:${env.SMSGATE_PASSWORD}`).toString("base64")}`;
  const body = JSON.stringify({ textMessage: { text }, phoneNumbers: [to] });
  // The docs show both /messages (current) and /message (older); try in that order.
  for (const path of ["messages", "message"]) {
    const res = await fetch(`${SMSGATE_URL}/${path}`, {
      method: "POST",
      headers: { authorization: auth, "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404 || res.status === 405) continue;
    if (!res.ok) log.error("sms_failed", { requestId, provider: "smsgate", status: res.status });
    else log.info("sms_sent", { requestId, provider: "smsgate" });
    return res.ok;
  }
  log.error("sms_failed", { requestId, provider: "smsgate", status: 404 });
  return false;
}

async function viaTwilio(to: string, text: string, requestId: string): Promise<boolean> {
  const sid = env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: env.TWILIO_FROM_NUMBER!, Body: text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) log.error("sms_failed", { requestId, provider: "twilio", status: res.status });
  else log.info("sms_sent", { requestId, provider: "twilio" });
  return res.ok;
}

export async function sendSms(toE164: string, text: string, requestId: string): Promise<boolean> {
  if (env.MESSAGING_PAUSED) return false; // off switch
  const provider = smsProvider();
  if (!provider) {
    log.warn("sms_not_configured", { requestId });
    return false;
  }
  try {
    const t = text.slice(0, 600);
    return provider === "smsgate" ? await viaSmsGate(toE164, t, requestId) : await viaTwilio(toE164, t, requestId);
  } catch {
    log.error("sms_failed", { requestId, provider, status: 0 });
    return false;
  }
}
