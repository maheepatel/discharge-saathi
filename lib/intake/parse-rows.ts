import { HttpError } from "@/lib/http/errors";
import type { Language } from "@/lib/config/constants";
import { withinDischargeWindow } from "@/lib/ai/schemas";
import { normalizeIndianPhone, stripAadhaar } from "@/lib/intake/sanitize";

// The day's discharge list (Excel or CSV) → validated patient rows.
// Pure: no I/O. Each row is checked on its own, so one bad row never blocks
// the rest. Rejections name the column, never the value (no PHI in errors).

export const MAX_ROWS = 200;

export type Cell = string | number | boolean | Date | null | undefined;
export type DischargeRow = {
  row: number; // 1-based, as the spreadsheet shows it (header = row 1)
  displayName: string;
  phone: string;
  language: Language;
  dischargeDate: string;
  procedure: string;
};
export type ParseResult = { valid: DischargeRow[]; rejected: { row: number; reason: string }[] };

/** Minimal RFC 4180 CSV: quotes, escaped quotes, CRLF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

const COLUMNS = {
  displayName: ["name", "patient", "patient name", "patient's name", "full name"],
  phone: ["phone", "whatsapp", "whatsapp number", "mobile", "mobile number", "contact", "phone number"],
  language: ["language", "lang", "voice language"],
  dischargeDate: ["discharge date", "discharge_date", "date of discharge", "discharged", "date"],
  procedure: ["procedure", "surgery", "operation"],
} as const;
type Column = keyof typeof COLUMNS;

const LANGUAGE_ALIASES: Record<string, Language> = {
  hindi: "hi-IN", hi: "hi-IN", "hi-in": "hi-IN", "हिंदी": "hi-IN", "हिन्दी": "hi-IN",
  tamil: "ta-IN", ta: "ta-IN", "ta-in": "ta-IN", "தமிழ்": "ta-IN",
  kannada: "kn-IN", kn: "kn-IN", "kn-in": "kn-IN", "ಕನ್ನಡ": "kn-IN",
  english: "en-IN", en: "en-IN", "en-in": "en-IN",
};

const norm = (v: Cell) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : String(v)).trim();

function toIsoDate(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  const s = norm(v);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const build = (y: number, mo: number, d: number) => {
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
  };
  if (m) return build(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s); // Indian order: day/month/year
  if (m) return build(+m[3]!, +m[2]!, +m[1]!);
  return null;
}

function procedureOf(v: Cell): string {
  const s = norm(v).toLowerCase();
  if (!s || /\b(lscs|c-?section|caesarean|cesarean)\b/.test(s)) return "c-section";
  return "other";
}

export function parseDischargeRows(rows: Cell[][], now = Date.now()): ParseResult {
  const [header, ...body] = rows;
  if (!header) throw new HttpError(422, "The file is empty.");
  if (body.length > MAX_ROWS) throw new HttpError(413, `Up to ${MAX_ROWS} patients per file. Split the list and upload again.`);

  const index: Partial<Record<Column, number>> = {};
  header.forEach((h, i) => {
    const name = norm(h).toLowerCase().replace(/\s+/g, " ");
    for (const [col, aliases] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
      if (index[col] === undefined && aliases.includes(name)) index[col] = i;
    }
  });
  if (index.displayName === undefined || index.phone === undefined || index.dischargeDate === undefined) {
    throw new HttpError(422, "The first row must name the columns: name, phone and discharge date (language and procedure are optional).");
  }

  const valid: DischargeRow[] = [];
  const rejected: ParseResult["rejected"] = [];
  const seen = new Map<string, number>();
  const cell = (r: Cell[], col: Column) => (index[col] === undefined ? undefined : r[index[col]!]);

  body.forEach((r, i) => {
    const row = i + 2;
    const reject = (reason: string) => rejected.push({ row, reason });

    const name = stripAadhaar(norm(cell(r, "displayName"))).replace(/\s+/g, " ");
    if (!name) return reject("Name is missing");
    if (/^[=+\-@]/.test(name)) return reject("Name can't start with =, +, - or @");
    if (name.length > 80) return reject("Name is longer than 80 characters");

    const phone = normalizeIndianPhone(norm(cell(r, "phone")));
    if (!phone) return reject("WhatsApp number is not a 10-digit Indian mobile");

    const langRaw = norm(cell(r, "language")).toLowerCase();
    const language = langRaw ? LANGUAGE_ALIASES[langRaw] : "hi-IN";
    if (!language) return reject("Language must be Hindi, Tamil, Kannada or English");

    const dischargeDate = toIsoDate(cell(r, "dischargeDate"));
    if (!dischargeDate) return reject("Discharge date must be like 30/11/2026");
    if (!withinDischargeWindow(dischargeDate, now)) return reject("Discharge date must be within the last 60 days or next 7");

    const key = `${phone}|${dischargeDate}`;
    const first = seen.get(key);
    if (first) return reject(`Same phone and discharge date as row ${first}`);
    seen.set(key, row);

    valid.push({ row, displayName: name, phone, language, dischargeDate, procedure: procedureOf(cell(r, "procedure")) });
  });

  return { valid, rejected };
}
