import { z } from "zod";
import { getPatient } from "@/lib/db/checkins";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { draftNurseReport } from "@/lib/nursing/format";
import { scoresFor, warningsFor } from "@/lib/nursing/scores";
import { templateById } from "@/lib/nursing/templates";

// Dictation -> draft form for the nurse to check. Nothing is saved here.
const Body = z.object({ patientId: z.uuid(), templateId: z.string().max(40), text: z.string().trim().min(3).max(8000) });

export const POST = withRoute(async (req, _ctx, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "Choose a report format and dictate the note first.");
  const t = templateById(body.data.templateId);
  if (!t) throw new HttpError(400, "Choose a report format first.");
  if (!(await getPatient(staff, body.data.patientId))) throw new HttpError(404, "Patient not found.");
  const d = await draftNurseReport(t, body.data.text, staff.hospitalId, requestId);
  return Response.json({ ...d, scores: scoresFor(t, d.values), warnings: warningsFor(t, d.values) });
});
