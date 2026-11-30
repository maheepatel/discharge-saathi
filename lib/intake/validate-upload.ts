import { LIMITS } from "@/lib/config/constants";
import { HttpError } from "@/lib/http/errors";

// What an upload really is, decided by its first bytes. The file name and the
// browser's content-type are never trusted (T8).

export type FileKind = "pdf" | "png" | "jpeg" | "webp" | "docx";

export const MEDIA_TYPE: Record<FileKind, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function startsWith(data: Uint8Array, sig: readonly number[], offset = 0): boolean {
  if (data.length < offset + sig.length) return false;
  return sig.every((b, i) => data[offset + i] === b);
}

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

function containsAscii(data: Uint8Array, needle: string, limit: number): boolean {
  const n = ascii(needle);
  const end = Math.min(data.length, limit) - n.length;
  outer: for (let i = 0; i <= end; i++) {
    for (let j = 0; j < n.length; j++) if (data[i + j] !== n[j]) continue outer;
    return true;
  }
  return false;
}

export function detectFileKind(data: Uint8Array): FileKind | null {
  if (startsWith(data, ascii("%PDF-"))) return "pdf";
  if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(data, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(data, ascii("RIFF")) && startsWith(data, ascii("WEBP"), 8)) return "webp";
  // DOCX is a zip whose first entries name [Content_Types].xml and word/.
  // Look only in the first 64 KB so a crafted zip can't make us scan it all.
  if (startsWith(data, [0x50, 0x4b, 0x03, 0x04])) {
    const head = 64 * 1024;
    if (containsAscii(data, "[Content_Types].xml", head) && containsAscii(data, "word/", head)) return "docx";
  }
  return null;
}

export type ValidUpload = { kind: FileKind; mediaType: string; bytes: Uint8Array };

export function validateUpload(
  data: Uint8Array,
  _fileName: string,
  opts: { maxBytes?: number } = {},
): ValidUpload {
  const maxBytes = opts.maxBytes ?? LIMITS.uploadMaxBytes;
  if (data.byteLength === 0) throw new HttpError(400, "The file is empty.");
  if (data.byteLength > maxBytes) {
    throw new HttpError(413, `The file is too large. The limit is ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }
  const kind = detectFileKind(data);
  if (!kind) throw new HttpError(415, "Upload a PDF, Word file, or a JPG, PNG or WEBP photo.");
  return { kind, mediaType: MEDIA_TYPE[kind], bytes: data };
}
