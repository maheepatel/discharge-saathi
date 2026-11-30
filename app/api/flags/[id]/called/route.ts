import { markFlagCalled } from "@/lib/flags/flags";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";

// Nurse marks a flag as handled (called the family). Idempotent.
export const POST = withRoute(async (_req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  if (!(await markFlagCalled(staff, id))) throw new HttpError(404, "Flag not found.");
  log.info("flag_called", { requestId, flagId: id });
  return Response.json({ ok: true });
});
