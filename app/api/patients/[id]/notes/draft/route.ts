import { z } from "zod";
import { getPatient } from "@/lib/db/checkins";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { formatNurseNote } from "@/lib/notes/format";

// Dictated nurse note -> draft report for the nurse to check. Nothing is saved here.
const Body = z.object({ text: z.string().trim().min(5).max(8000) });

export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  if (!(await getPatient(staff, id))) throw new HttpError(404, "Patient not found.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "Say or type the note first (at least a few words).");
  return Response.json(await formatNurseNote(body.data.text, staff.hospitalId, requestId));
});
