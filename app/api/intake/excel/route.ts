import { readSheet } from "read-excel-file/node";
import { emptyPlanFields } from "@/lib/ai/schemas";
import { createDraftsBatch } from "@/lib/db/plans";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { parseCsv, parseDischargeRows, type Cell } from "@/lib/intake/parse-rows";
import { log } from "@/lib/log";

// The day's discharge list (XLSX or CSV) → one draft per valid row.
// Rows get empty plans marked for review; the plan is added per patient later.

const MAX_BYTES = 1024 * 1024; // a 200-row list is a few KB; 1 MB bounds unzip work

function isXlsx(b: Uint8Array): boolean {
  if (!(b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04)) return false;
  const head = new TextDecoder("latin1").decode(b.subarray(0, 64 * 1024));
  return head.includes("xl/") || head.includes("[Content_Types].xml");
}

function looksLikeText(b: Uint8Array): boolean {
  const sample = b.subarray(0, 4096);
  return !sample.some((c) => c === 0) && new TextDecoder("utf-8", { fatal: false }).decode(sample).includes(",");
}

export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const staff = await requireStaff();
  rateLimit("upload", staff.userId);

  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Send the file as multipart/form-data.");
  }
  const declared = Number(req.headers.get("content-length") ?? "NaN");
  if (!Number.isFinite(declared)) throw new HttpError(411, "Content-Length is required.");
  if (declared > MAX_BYTES + 16 * 1024) throw new HttpError(413, "The list is too large. Keep it under 1 MB (about 200 patients).");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "The upload could not be read.");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an Excel or CSV file.");
  for (const k of form.keys()) if (k !== "file") throw new HttpError(400, "Only the file is expected.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0) throw new HttpError(400, "The file is empty.");
  if (bytes.byteLength > MAX_BYTES) throw new HttpError(413, "The list is too large. Keep it under 1 MB.");

  let rows: Cell[][];
  if (isXlsx(bytes)) {
    try {
      rows = (await readSheet(Buffer.from(bytes))) as Cell[][];
    } catch {
      throw new HttpError(422, "The Excel file could not be read. Save it again as .xlsx or CSV.");
    }
  } else if (looksLikeText(bytes)) {
    rows = parseCsv(new TextDecoder("utf-8").decode(bytes));
  } else {
    throw new HttpError(415, "Upload an Excel (.xlsx) or CSV file.");
  }

  const { valid, rejected } = parseDischargeRows(rows);
  const fields = {
    ...emptyPlanFields(),
    notes: "Imported from the discharge list. Add the plan: dictate or upload the summary.",
    uncertain: ["all"],
  };
  const { patientIds } = await createDraftsBatch(
    staff,
    valid.map((v) => ({
      displayName: v.displayName,
      phoneE164: v.phone,
      language: v.language,
      dischargeDate: v.dischargeDate,
      procedure: v.procedure,
      source: "excel" as const,
      rawText: null,
      fields: { ...fields, procedure: v.procedure === "c-section" ? ("c-section" as const) : ("other" as const) },
    })),
  );

  log.info("excel_imported", { requestId, created: patientIds.length, rejected: rejected.length });
  return Response.json({ created: patientIds.length, rejected }, { status: 201 });
});
