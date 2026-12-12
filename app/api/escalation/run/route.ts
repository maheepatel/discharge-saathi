import { after } from "next/server";
import { drainInbound } from "@/lib/agent/inbound-queue";
import { sweepUndelivered } from "@/lib/agent/sms-backup";
import { handleInbound } from "@/lib/agent/whatsapp-agent";
import { escalateAllOverdue, escalateOverdue } from "@/lib/flags/flags";
import { withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";

// Backup escalation sweep: the dashboard calls it every 30 s while open. The
// main paths need no browser: a red flag alerts the ward on creation, and
// /api/cron/escalate (any scheduler, every 5 min) re-alerts overdue ones.
// It also works through due retries in the WhatsApp inbound queue.
export const POST = withRoute(async (_req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("webhook", staff.userId);
  // Demo sessions keep the per-hospital sweep; real mode sweeps every hospital
  // with the server client (the same sweep the daily job and WhatsApp run).
  const escalated = staff.mode === "demo" ? await escalateOverdue(staff, requestId) : await escalateAllOverdue(requestId);
  // Also retries family WhatsApp messages that failed while a service was down.
  after(() => drainInbound(handleInbound, { limit: 10 }).then(() => undefined));
  after(() => sweepUndelivered(requestId).then(() => undefined));
  return Response.json({ escalated });
});

