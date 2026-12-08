import { PlanEditSchema, updateDraftPlan } from "@/lib/db/edit-plan";
import { HttpError, withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";

// Clinical staff correct the draft plan before approving (id = patient id).
// Families and anyone signed out never reach this (front door + role check).
export const PUT = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("upload", staff.userId);
  const { id } = await ctx.params;
  const fields = await parseJsonBody(req, PlanEditSchema, { maxBytes: 64 * 1024 });
  const r = await updateDraftPlan(staff, id, fields);
  if (r === "not_found") throw new HttpError(404, "Patient not found.");
  if (r === "approved") throw new HttpError(409, "This plan is already approved and can't be changed.");
  log.info("plan_edited", { requestId, patientId: id });
  return Response.json({ ok: true });
});
