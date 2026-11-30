import { extractPlan } from "@/lib/ai/extract-plan";
import { IntakeDictationSchema } from "@/lib/ai/schemas";
import { createDraft } from "@/lib/db/plans";
import { withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { fieldsForDraft } from "@/lib/intake/notes";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";

// Dictated or pasted discharge text -> draft plan for nurse review.
export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("ai", staff.userId);
  const body = await parseJsonBody(req, IntakeDictationSchema, { maxBytes: 64 * 1024 });

  const text = stripAadhaar(body.text);
  const result = await extractPlan({ kind: "text", text }, { hospitalId: staff.hospitalId, requestId });

  const { patientId } = await createDraft(staff, {
    displayName: body.displayName,
    phoneE164: body.phone,
    language: body.language,
    dischargeDate: body.dischargeDate,
    procedure: result.fields.procedure,
    source: "dictation",
    rawText: text,
    fields: fieldsForDraft(result),
  });

  log.info("draft_created", { requestId, source: "dictation", ok: result.ok, reason: result.ok ? "" : result.reason });
  return Response.json(
    {
      patientId,
      extracted: result.ok,
      engine: result.ok ? result.engine : null,
      // Shown to the nurse so a failed extraction is never silent.
      reason: result.ok ? null : result.reason,
    },
    { status: 201 },
  );
});
