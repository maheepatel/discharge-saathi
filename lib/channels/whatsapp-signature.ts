import { createHmac, timingSafeEqual } from "node:crypto";

// Verifies Meta's X-Hub-Signature-256 header over the RAW request body.
// Fails closed: a missing header, missing secret or malformed value is "invalid".
// Never verify a re-serialised JSON body; byte differences break the HMAC.

const PREFIX = "sha256=";

export function verifyWhatsAppSignature(
  rawBody: Uint8Array | string,
  header: string | null | undefined,
  appSecret: string | undefined,
): boolean {
  if (!appSecret || !header || !header.startsWith(PREFIX)) return false;

  const received = header.slice(PREFIX.length);
  if (!/^[0-9a-f]{64}$/i.test(received)) return false;

  const expected = createHmac("sha256", appSecret)
    .update(typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : Buffer.from(rawBody))
    .digest();
  const given = Buffer.from(received, "hex");

  return given.length === expected.length && timingSafeEqual(given, expected);
}
