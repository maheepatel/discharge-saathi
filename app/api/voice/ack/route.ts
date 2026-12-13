import { ackTokenOk } from "@/lib/channels/voice-call";
import { acknowledgeByPhone } from "@/lib/flags/call-ladder";
import { log } from "@/lib/log";

// Twilio calls this when someone presses a key on a red-alert call.
// The flag id is signed (ackToken), so a stranger can't silence an alert.

const twiml = (text: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Aditi" language="en-IN">${text}</Say></Response>`, {
    headers: { "content-type": "text/xml; charset=utf-8" },
  });

export async function POST(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const flagId = url.searchParams.get("f") ?? "";
  const token = url.searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(flagId) || !ackTokenOk(flagId, token)) return new Response("Not allowed.", { status: 403 });
  const form = await req.formData().catch(() => null);
  const digits = String(form?.get("Digits") ?? "");
  if (digits !== "1") return twiml("No problem. The alert stays open on the dashboard. Goodbye.");
  const counted = await acknowledgeByPhone(flagId);
  log.warn("alert_call_acknowledged", { counted });
  return twiml("Thank you. Further calls are stopped. Please call the family now, then press Mark called on the dashboard. Goodbye.");
}
