import { approvePlan } from "@/lib/db/approve";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";
import { z } from "zod";

const Body = z.object({ confirmedWarnings: z.boolean().optional() }).catch({});

// Nurse/doctor approves the plan (id = patient id). Idempotent.
export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  const body = Body.parse(await req.json().catch(() => ({})));
  const r = await approvePlan(staff, id, body.confirmedWarnings === true);
  if (r === "not_found") throw new HttpError(404, "Patient not found.");
  if (r === "warnings") throw new HttpError(409, "The dose check flagged medicine lines. Reload, check them with the doctor, then approve.");
  if (r === "empty") throw new HttpError(422, "Add at least one medicine before approving.");
  log.info("plan_approved", { requestId, patientId: id });
  return Response.json({ ok: true });
});
