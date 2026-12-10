import { after } from "next/server";
import { drainInbound } from "@/lib/agent/inbound-queue";
import { handleInbound } from "@/lib/agent/whatsapp-agent";
import { escalateOverdue } from "@/lib/flags/flags";
import { withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";

// Runs the escalation sweep for the signed-in staff member's hospital. The
// dashboard calls it every 30 s while open (Vercel Hobby cron runs only daily).
// It also works through due retries in the WhatsApp inbound queue.
export const POST = withRoute(async (_req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("webhook", staff.userId);
  const escalated = await escalateOverdue(staff, requestId);
  // Also retries family WhatsApp messages that failed while a service was down.
  after(() => drainInbound(handleInbound, { limit: 10 }).then(() => undefined));
  return Response.json({ escalated });
});

