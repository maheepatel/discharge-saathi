import { extractPlan } from "@/lib/ai/extract-plan";
import { IntakeVoiceSchema } from "@/lib/ai/schemas";
import { createDraft } from "@/lib/db/plans";
import { withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { fieldsForDraft } from "@/lib/intake/notes";
import { extractPatientDetails } from "@/lib/intake/patient-details";
import { MISSING_SPOKEN, resolvePatient } from "@/lib/intake/resolve-patient";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";

const istToday = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);

// Voice-first intake (Wispr Flow): the doctor says everything once. The plan
// AND the patient's name, number, language and date are read from the same
// words; typed fields are optional corrections. Nothing is saved until the
// name and WhatsApp number are known.
export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("ai", staff.userId);
  const body = await parseJsonBody(req, IntakeVoiceSchema, { maxBytes: 64 * 1024 });

  const text = stripAadhaar(body.text);
  const today = istToday();
  const heard = extractPatientDetails(text, today);
  const result = await extractPlan({ kind: "text", text }, { hospitalId: staff.hospitalId, requestId, withPatient: { today }, fast: true });

  const resolved = resolvePatient(
    {
      typed: { displayName: body.displayName, phone: body.phone, language: body.language, dischargeDate: body.dischargeDate },
      heard,
      model: result.ok ? (result.patient ?? null) : null,
    },
    today,
  );
  if (!resolved.ok) {
    const what = resolved.missing.map((m) => MISSING_SPOKEN[m]).join(" and ");
    return Response.json(
      { error: `I didn't catch ${what}. Say it in the box, then press Ctrl+Enter.`, missing: resolved.missing, requestId },
      { status: 422 },
    );
  }
  const p = resolved.patient;

  const { patientId } = await createDraft(staff, {
    displayName: p.displayName,
    phoneE164: p.phone,
    language: p.language,
    dischargeDate: p.dischargeDate,
    procedure: result.fields.procedure,
    source: "dictation",
    rawText: text,
    fields: fieldsForDraft(result),
  });

  log.info("draft_created", { requestId, source: "dictation", ok: result.ok, reason: result.ok ? "" : result.reason });
  return Response.json(
    { patientId, extracted: result.ok, engine: result.ok ? result.engine : null, reason: result.ok ? null : result.reason },
    { status: 201 },
  );
});
