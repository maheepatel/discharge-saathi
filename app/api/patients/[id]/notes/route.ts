import { z } from "zod";
import { getPatient } from "@/lib/db/checkins";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";
import { cleanReport, NurseReportSchema } from "@/lib/notes/report";
import { saveNurseNote } from "@/lib/notes/store";
import { stripAadhaar } from "@/lib/intake/sanitize";

// The nurse has checked the draft: save the raw dictation and the report together.
const Body = z.object({ text: z.string().trim().min(5).max(8000), report: NurseReportSchema });

export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  if (!(await getPatient(staff, id))) throw new HttpError(404, "Patient not found.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "The note could not be read. Try again.");
  const note = await saveNurseNote(staff, id, stripAadhaar(body.data.text), cleanReport(body.data.report), staff.displayName);
  if (!note) throw new HttpError(503, "Could not save the note. Has migration 0010 been run?");
  log.info("nurse_note_saved", { requestId });
  return Response.json({ ok: true, id: note.id });
});
