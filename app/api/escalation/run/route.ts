import { escalateOverdue } from "@/lib/flags/flags";
import { withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";

// Runs the escalation sweep for the signed-in staff member's hospital. The
// dashboard calls it every 30 s while open (Vercel Hobby cron runs only daily).
export const POST = withRoute(async (_req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("webhook", staff.userId);
  const escalated = await escalateOverdue(staff, requestId);
  return Response.json({ escalated });
});

