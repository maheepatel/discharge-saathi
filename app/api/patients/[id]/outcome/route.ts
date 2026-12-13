import { z } from "zod";
import { getPatient } from "@/lib/db/checkins";
import { closeFollowUp, OUTCOMES, reopenFollowUp } from "@/lib/db/outcome";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";

// Close follow-up with an outcome (e.g. recovered, fit), or reopen it.
const Body = z.union([
  z.object({ action: z.literal("close"), outcome: z.enum(OUTCOMES.map((o) => o.id) as [string, ...string[]]), note: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal("reopen") }),
]);

export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  if (!(await getPatient(staff, id))) throw new HttpError(404, "Patient not found.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "Choose how the follow-up ended.");
  const ok =
    body.data.action === "close"
      ? await closeFollowUp(staff, id, body.data.outcome as (typeof OUTCOMES)[number]["id"], body.data.note ? stripAadhaar(body.data.note) : null)
      : await reopenFollowUp(staff, id);
  if (!ok) throw new HttpError(503, "Could not save. Has migration 0012 been run?");
  log.info("followup_outcome", { requestId, action: body.data.action });
  return Response.json({ ok: true });
});
