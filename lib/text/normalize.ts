// Text helpers shared by triage and logging. Pure functions, no I/O.

/** Lowercase, Unicode-normalise, strip zero-width characters and collapse spaces. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFC")
    .replace(/[​-‍⁠﻿]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** +919876543210 -> +91******3210. Anything that isn't a phone number is fully masked. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return "***";
  const country = digits.length > 10 ? digits.slice(0, digits.length - 10) : "";
  const last4 = digits.slice(-4);
  return `+${country}******${last4}`;
}

/** Redact 4–8 digit runs (OTPs, PINs) and 12-digit runs (Aadhaar-like) before logging. */
export function redactSensitive(text: string): string {
  return text
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[REDACTED-12]")
    .replace(/\b\d{4,8}\b/g, "[REDACTED]");
}
