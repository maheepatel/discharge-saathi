import { z } from "zod";
import { getPatient } from "@/lib/db/checkins";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";
import { scoresFor, warningsFor } from "@/lib/nursing/scores";
import { saveNurseReport } from "@/lib/nursing/store";
import { allFields, PATIENT_TYPES, templateById } from "@/lib/nursing/templates";

// The nurse checked the draft and approved it: save. Only the format's own
// fields are kept, and scores/warnings are worked out again here by code.
const Body = z.object({
  patientId: z.uuid(),
  templateId: z.string().max(40),
  patientType: z.enum(PATIENT_TYPES.map((p) => p.id) as [string, ...string[]]).nullable(),
  text: z.string().trim().max(8000),
  values: z.record(z.string().max(60), z.string().max(2000)),
});

export const POST = withRoute(async (req, _ctx, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "The report could not be read. Try again.");
  const t = templateById(body.data.templateId);
  if (!t) throw new HttpError(400, "Unknown report format.");
  if (!(await getPatient(staff, body.data.patientId))) throw new HttpError(404, "Patient not found.");
  const keys = new Set(allFields(t).map((f) => f.key));
  const fields = Object.fromEntries(
    Object.entries(body.data.values)
      .filter(([k, v]) => keys.has(k) && v.trim())
      .map(([k, v]) => [k, stripAadhaar(v.trim())]),
  );
  if (!Object.keys(fields).length) throw new HttpError(400, "The report is empty. Fill at least one field.");
  const saved = await saveNurseReport(staff, {
    patient_id: body.data.patientId,
    template_id: t.id,
    patient_type: body.data.patientType,
    raw_text: stripAadhaar(body.data.text),
    fields,
    scores: scoresFor(t, fields),
    warnings: warningsFor(t, fields),
  });
  if (!saved) throw new HttpError(503, "Could not save the report. Has migration 0011 been run?");
  log.info("nurse_report_saved", { requestId, template: t.id });
  return Response.json({ ok: true, id: saved.id, createdAt: saved.created_at });
});
