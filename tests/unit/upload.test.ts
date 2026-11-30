import { describe, expect, it } from "vitest";
import { detectFileKind, validateUpload } from "@/lib/intake/validate-upload";
import { HttpError } from "@/lib/http/errors";

const bytes = (...b: number[]) => new Uint8Array(b);
const ascii = (s: string) => new TextEncoder().encode(s);
function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const PDF = concat(ascii("%PDF-1.7\n"), new Uint8Array(100));
const PNG = concat(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), new Uint8Array(50));
const JPEG = concat(bytes(0xff, 0xd8, 0xff, 0xe0), new Uint8Array(50));
const WEBP = concat(ascii("RIFF"), bytes(0, 0, 0, 0), ascii("WEBPVP8 "), new Uint8Array(20));
const DOCX = concat(bytes(0x50, 0x4b, 0x03, 0x04), ascii("....[Content_Types].xml....word/document.xml"), new Uint8Array(20));
const ZIP_NOT_DOCX = concat(bytes(0x50, 0x4b, 0x03, 0x04), ascii("....just a zip...."), new Uint8Array(20));
const EXE = concat(ascii("MZ"), new Uint8Array(100));

describe("detectFileKind (magic bytes, not the name)", () => {
  it.each([
    ["pdf", PDF],
    ["png", PNG],
    ["jpeg", JPEG],
    ["webp", WEBP],
    ["docx", DOCX],
  ] as const)("detects %s", (kind, data) => {
    expect(detectFileKind(data)).toBe(kind);
  });

  it("refuses a zip that is not a Word file", () => {
    expect(detectFileKind(ZIP_NOT_DOCX)).toBeNull();
  });

  it("refuses an executable and empty input", () => {
    expect(detectFileKind(EXE)).toBeNull();
    expect(detectFileKind(new Uint8Array())).toBeNull();
  });
});

describe("validateUpload", () => {
  it("trusts the bytes over the file name", () => {
    expect(validateUpload(PNG, "summary.pdf").kind).toBe("png");
  });

  it("refuses an .exe renamed to .pdf with 415", () => {
    expect(() => validateUpload(EXE, "summary.pdf")).toThrow(HttpError);
    try {
      validateUpload(EXE, "summary.pdf");
    } catch (e) {
      expect((e as HttpError).status).toBe(415);
    }
  });

  it("refuses a file over the cap with 413", () => {
    const big = concat(PDF, new Uint8Array(200));
    try {
      validateUpload(big, "a.pdf", { maxBytes: 100 });
      expect.unreachable();
    } catch (e) {
      expect((e as HttpError).status).toBe(413);
    }
  });

  it("refuses an empty file with 400", () => {
    try {
      validateUpload(new Uint8Array(), "a.pdf");
      expect.unreachable();
    } catch (e) {
      expect((e as HttpError).status).toBe(400);
    }
  });

  it("returns the media type to send onwards", () => {
    expect(validateUpload(JPEG, "x.jpg").mediaType).toBe("image/jpeg");
    expect(validateUpload(PDF, "x.pdf").mediaType).toBe("application/pdf");
  });
});
