import { approvePlan } from "@/lib/db/approve";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";

// Nurse/doctor approves the plan (id = patient id). Idempotent.
export const POST = withRoute(async (_req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  const r = await approvePlan(staff, id);
  if (r === "not_found") throw new HttpError(404, "Patient not found.");
  if (r === "empty") throw new HttpError(422, "Add at least one medicine before approving.");
  log.info("plan_approved", { requestId, patientId: id });
  return Response.json({ ok: true });
});
