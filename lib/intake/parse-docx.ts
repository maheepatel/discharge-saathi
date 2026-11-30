import "server-only";
import mammoth from "mammoth";
import { LIMITS } from "@/lib/config/constants";
import { HttpError } from "@/lib/http/errors";

// DOCX → plain text. Input is already validated (magic bytes, ≤ 4 MB), which
// bounds how far a crafted zip can expand. Output is capped too.
export async function parseDocx(bytes: Uint8Array): Promise<string> {
  let text: string;
  try {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = result.value;
  } catch {
    throw new HttpError(422, "The Word file could not be read. Try saving it again or upload a PDF.");
  }
  const clean = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length < 20) throw new HttpError(422, "The Word file has almost no text.");
  return clean.slice(0, LIMITS.docxMaxTextChars);
}
