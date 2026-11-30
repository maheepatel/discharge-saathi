// Structured logging that is safe for health data.
// - Keys that usually carry PHI are dropped, not masked.
// - Every string value is passed through redact(): phone numbers are masked
//   to the last 4 digits; OTP-like and Aadhaar-like digit runs are removed.

const DROP_KEYS = new Set([
  "transcript",
  "text",
  "raw_text",
  "rawText",
  "home_plan",
  "homePlan",
  "fields",
  "answers",
  "phone",
  "phone_e164",
  "phoneE164",
  "display_name",
  "displayName",
  "password",
  "token",
]);

// A phone-like run: optional +, then 10-15 digits possibly split by spaces or dashes.
const PHONE = /(\+?)(\d[\d -]{8,16}\d)/g;
// A 4-8 digit run not part of a date, time or longer number.
// The `*` exclusion keeps the last 4 digits of an already-masked phone.
const SHORT_CODE = /(?<![\d:/*-])\d{4,8}(?![\d:/-])/g;

export function redact(input: string): string {
  let out = input.replace(PHONE, (match, plus: string, body: string) => {
    const digits = body.replace(/\D/g, "");
    // Dates like 2026-11-30 have 8 digits and are left for the next pass.
    if (digits.length < 10) return match;
    if (digits.length === 12 && !plus) return "[redacted]"; // Aadhaar-shaped
    const cc = plus ? `+${digits.slice(0, digits.length - 10)}` : "";
    return `${cc}******${digits.slice(-4)}`;
  });
  out = out.replace(SHORT_CODE, "[redacted]");
  return out;
}

type Fields = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clean(fields: Fields): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(fields)) {
    if (DROP_KEYS.has(k)) continue;
    // UUIDs (requestId, entity ids) carry no PHI and must stay searchable.
    if (typeof v === "string" && UUID.test(v)) out[k] = v;
    else if (typeof v === "string") out[k] = redact(v);
    else if (typeof v === "number" || typeof v === "boolean" || v === null) out[k] = v;
    else out[k] = "[omitted]";
  }
  return out;
}

function line(level: string, event: string, fields: Fields): string {
  return JSON.stringify({ level, event, at: new Date().toISOString(), ...clean(fields) });
}

export const log = {
  info(event: string, fields: Fields = {}) {
    console.warn(line("info", event, fields));
  },
  warn(event: string, fields: Fields = {}) {
    console.warn(line("warn", event, fields));
  },
  error(event: string, fields: Fields = {}) {
    console.error(line("error", event, fields));
  },
};
