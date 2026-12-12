import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/config/env";
import { escalateAllOverdue } from "@/lib/flags/flags";
import { sweepUndelivered } from "@/lib/agent/sms-backup";
import { HttpError, withRoute } from "@/lib/http/errors";

// Escalation + SMS-backup sweep with no browser. Vercel Hobby cron runs only daily, so point
// any free scheduler (cron-job.org, Supabase pg_cron + pg_net, GitHub Actions)
// at this every 5 minutes with "Authorization: Bearer <CRON_SECRET>".
// Red flags still alert the ward the moment they are created; this re-alerts
// the ones nobody marked called within 2 hours.

const same = (a: string, b: string) => {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

export const GET = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const secret = env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !given || !same(given, secret)) throw new HttpError(401, "Not allowed.");
  const escalated = await escalateAllOverdue(requestId);
  // Reminders WhatsApp accepted but never delivered (phone off) → SMS after 2 hours.
  const smsBackups = await sweepUndelivered(requestId);
  return Response.json({ ok: true, escalated, smsBackups });
});
