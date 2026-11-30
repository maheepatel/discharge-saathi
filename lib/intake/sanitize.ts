// Input clean-up for intake. Pure functions.

// 12 digits, optionally grouped 4-4-4 by spaces or dashes, not part of a longer
// number and not preceded by "+" (so phone numbers survive).
const AADHAAR = /(?<![\d+])\d{4}[ -]?\d{4}[ -]?\d{4}(?!\d)/g;

/** We never store Aadhaar numbers: remove anything shaped like one. */
export function stripAadhaar(text: string): string {
  return text.replace(AADHAAR, "[removed]");
}

/** Accepts common Indian mobile formats; returns E.164 (+91XXXXXXXXXX) or null. */
export function normalizeIndianPhone(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+91")) return null;
  let digits = trimmed.replace(/[\s()-]/g, "").replace(/^\+/, "");
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  // Indian mobiles are 10 digits starting 6-9.
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `+91${digits}`;
}
