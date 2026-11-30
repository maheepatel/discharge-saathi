import type { ExtractionInput, ExtractionResult } from "@/lib/ai/extract-plan";
import { FAILURE_NOTE } from "@/lib/intake/notes";
import type { ValidUpload } from "@/lib/intake/validate-upload";
import { stripAadhaar } from "@/lib/intake/sanitize";
import type { OcrLanguage, OcrResult } from "@/lib/ocr/sarvam-vision";

// Decides how one uploaded file is read:
//   DOCX                     → text (mammoth) → Claude/demo on text
//   photo or PDF, OCR=sarvam → Sarvam Vision text → Claude on text
//                              (on any OCR failure: Claude reads the file itself)
//   photo or PDF, otherwise  → Claude reads the file itself
// Dependencies are injected so every path is unit-tested without keys.

export type ReadUploadDeps = {
  extract: (input: ExtractionInput) => Promise<ExtractionResult>;
  parseDocx: (bytes: Uint8Array) => Promise<string>;
  ocr: ((file: ValidUpload & { fileName: string }, language: OcrLanguage) => Promise<OcrResult>) | null;
};

export type ReadUploadResult = {
  result: ExtractionResult;
  rawText: string | null; // text we can show beside the fields (null: the original is a scan/PDF)
  path: "docx" | "ocr" | "direct" | "ocr_fallback";
};

const toBase64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

function direct(file: ValidUpload): ExtractionInput {
  if (file.kind === "pdf") return { kind: "pdf", base64: toBase64(file.bytes) };
  const mediaType = file.mediaType as "image/jpeg" | "image/png" | "image/webp";
  return { kind: "image", base64: toBase64(file.bytes), mediaType };
}

function withNote(r: ExtractionResult, note: string): ExtractionResult {
  const notes = [r.fields.notes, note].filter(Boolean).join(" ");
  return { ...r, fields: { ...r.fields, notes } } as ExtractionResult;
}

export async function readUpload(
  file: ValidUpload & { fileName: string },
  docLanguage: OcrLanguage,
  deps: ReadUploadDeps,
): Promise<ReadUploadResult> {
  if (file.kind === "docx") {
    const text = stripAadhaar(await deps.parseDocx(file.bytes));
    return { result: await deps.extract({ kind: "text", text }), rawText: text, path: "docx" };
  }

  if (deps.ocr) {
    const ocr = await deps.ocr(file, docLanguage);
    if (ocr.ok) {
      const text = stripAadhaar(ocr.text);
      let result = await deps.extract({ kind: "text", text });
      if (ocr.partial) result = withNote(result, FAILURE_NOTE.ocr_partial);
      return { result, rawText: text, path: "ocr" };
    }
    // OCR failed: Claude reads the file itself. Said in the notes, never silent.
    const result = withNote(await deps.extract(direct(file)), FAILURE_NOTE.ocr_fallback);
    return { result, rawText: null, path: "ocr_fallback" };
  }

  return { result: await deps.extract(direct(file)), rawText: null, path: "direct" };
}
