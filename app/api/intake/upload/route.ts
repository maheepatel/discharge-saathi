import { env, shouldUseSarvamOcr } from "@/lib/config/env";
import { LIMITS } from "@/lib/config/constants";
import { extractPlan } from "@/lib/ai/extract-plan";
import { IntakeUploadFieldsSchema } from "@/lib/ai/schemas";
import { createDraft } from "@/lib/db/plans";
import { storePatientFile } from "@/lib/db/files";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { fieldsForDraft } from "@/lib/intake/notes";
import { parseDocx } from "@/lib/intake/parse-docx";
import { readUpload } from "@/lib/intake/read-upload";
import { validateUpload } from "@/lib/intake/validate-upload";
import { log } from "@/lib/log";
import { sarvamParse } from "@/lib/ocr/sarvam-vision";

// A discharge summary as a PDF, Word file or phone photo → draft plan.
export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("upload", staff.userId);

  // Refuse big bodies before reading them (multipart parsing buffers the body).
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Send the file as multipart/form-data.");
  }
  const declared = Number(req.headers.get("content-length") ?? "NaN");
  if (!Number.isFinite(declared)) throw new HttpError(411, "Content-Length is required.");
  if (declared > LIMITS.uploadRequestMaxBytes + 64 * 1024) {
    throw new HttpError(413, "The file is too large. Photos are shrunk automatically; PDFs must be under 4 MB.");
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "The upload could not be read.");
  }

  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  // Only the expected text fields go into the schema; anything else is refused.
  const textFields: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) {
    if (k === "file") continue;
    if (typeof v !== "string") throw new HttpError(400, "Only one file can be uploaded.");
    textFields[k] = v;
  }
  const parsed = IntakeUploadFieldsSchema.safeParse(textFields);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({ path: i.path.join(".") || "(root)", message: i.message }));
    throw new HttpError(400, "Some patient details are missing or wrong.", details);
  }
  const fields = parsed.data;

  const upload = validateUpload(new Uint8Array(await file.arrayBuffer()), file.name, {
    maxBytes: LIMITS.uploadRequestMaxBytes,
  });

  rateLimit("ai", staff.userId);
  const sarvamKey = env.SARVAM_API_KEY;
  const useOcr = shouldUseSarvamOcr();
  const { result, rawText, path } = await readUpload({ ...upload, fileName: "discharge" }, fields.docLanguage, {
    extract: (input) => extractPlan(input, { hospitalId: staff.hospitalId, requestId }),
    parseDocx,
    ocr:
      useOcr && sarvamKey
        ? (f, language) => sarvamParse({ bytes: f.bytes, mediaType: f.mediaType, fileName: `discharge.${f.kind}` }, { apiKey: sarvamKey, language })
        : null,
  });

  const { patientId } = await createDraft(staff, {
    displayName: fields.displayName,
    phoneE164: fields.phone,
    language: fields.language,
    dischargeDate: fields.dischargeDate,
    procedure: result.fields.procedure,
    source: "upload",
    rawText,
    fields: fieldsForDraft(result),
  });
  // Keep the original document in the patient's record (private bucket).
  await storePatientFile(staff, patientId, upload.bytes, upload.mediaType, "discharge").catch(() => false);

  log.info("draft_created", { requestId, source: "upload", kind: upload.kind, path, ok: result.ok, reason: result.ok ? "" : result.reason });
  return Response.json(
    { patientId, extracted: result.ok, engine: result.ok ? result.engine : null, reason: result.ok ? null : result.reason },
    { status: 201 },
  );
});
