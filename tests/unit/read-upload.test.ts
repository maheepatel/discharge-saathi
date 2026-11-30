import { describe, expect, it, vi } from "vitest";
import { emptyPlanFields } from "@/lib/ai/schemas";
import type { ExtractionInput, ExtractionResult } from "@/lib/ai/extract-plan";
import { readUpload, type ReadUploadDeps } from "@/lib/intake/read-upload";
import { FAILURE_NOTE } from "@/lib/intake/notes";

const ok: ExtractionResult = { ok: true, engine: "claude", fields: { ...emptyPlanFields(), procedure: "c-section" } };
const jpeg = { kind: "jpeg" as const, mediaType: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff]), fileName: "p.jpg" };
const docx = { kind: "docx" as const, mediaType: "x", bytes: new Uint8Array([1]), fileName: "p.docx" };
const pdf = { kind: "pdf" as const, mediaType: "application/pdf", bytes: new Uint8Array([0x25]), fileName: "p.pdf" };

function deps(over: Partial<Omit<ReadUploadDeps, "extract">> = {}) {
  // The extract mock is always ours, so tests can read its calls.
  const extract = vi.fn<(input: ExtractionInput) => Promise<ExtractionResult>>(async () => ok);
  const rest: Omit<ReadUploadDeps, "extract"> = {
    parseDocx: vi.fn(async () => "Tab Iron 1 OD. Aadhaar 2345 6789 0123."),
    ocr: null,
    ...over,
  };
  return { ...rest, extract };
}

describe("readUpload", () => {
  it("DOCX goes through text, with Aadhaar removed before the AI sees it", async () => {
    const d = deps();
    const r = await readUpload(docx, "en-IN", d);
    expect(r.path).toBe("docx");
    const sent = d.extract.mock.calls[0]![0] as { kind: string; text: string };
    expect(sent.kind).toBe("text");
    expect(sent.text).not.toMatch(/2345/);
    expect(r.rawText).not.toMatch(/2345/);
  });

  it("without OCR, a photo goes straight to the AI as an image", async () => {
    const d = deps();
    const r = await readUpload(jpeg, "en-IN", d);
    expect(r.path).toBe("direct");
    expect(d.extract.mock.calls[0]![0]).toMatchObject({ kind: "image", mediaType: "image/jpeg" });
    expect(r.rawText).toBeNull();
  });

  it("a PDF without OCR goes to the AI as a document", async () => {
    const d = deps();
    await readUpload(pdf, "en-IN", d);
    expect(d.extract.mock.calls[0]![0]).toMatchObject({ kind: "pdf" });
  });

  it("with OCR, the AI gets Sarvam's text and the nurse sees it as the original", async () => {
    const d = deps({ ocr: vi.fn(async () => ({ ok: true as const, text: "Tab Paracetamol 500 mg", partial: false })) });
    const r = await readUpload(jpeg, "hi-IN", d);
    expect(r.path).toBe("ocr");
    expect(d.extract.mock.calls[0]![0]).toEqual({ kind: "text", text: "Tab Paracetamol 500 mg" });
    expect(r.rawText).toBe("Tab Paracetamol 500 mg");
  });

  it("falls back to the AI reading the image when OCR fails, and says so in the notes", async () => {
    const d = deps({ ocr: vi.fn(async () => ({ ok: false as const, reason: "timeout" as const })) });
    const r = await readUpload(jpeg, "en-IN", d);
    expect(r.path).toBe("ocr_fallback");
    expect(d.extract.mock.calls[0]![0]).toMatchObject({ kind: "image" });
    expect(r.result.fields.notes).toContain(FAILURE_NOTE.ocr_fallback);
  });

  it("flags partial OCR in the notes", async () => {
    const d = deps({ ocr: vi.fn(async () => ({ ok: true as const, text: "some text here", partial: true })) });
    const r = await readUpload(jpeg, "en-IN", d);
    expect(r.result.fields.notes).toContain(FAILURE_NOTE.ocr_partial);
  });
});
