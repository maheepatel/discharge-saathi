import type { Language } from "@/lib/config/constants";
import { normalizeIndianPhone, stripAadhaar } from "@/lib/intake/sanitize";

// Reads the patient's name, WhatsApp number, language and discharge date out
// of a dictation, so the doctor can say everything once into Wispr Flow.
// Pure and keyless: it runs in the browser as they type. It only suggests:
// the form shows what it filled and the nurse checks it.

export type PatientDetails = Partial<{
  displayName: string;
  phone: string;
  language: Language;
  dischargeDate: string;
}>;

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number): string | undefined {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined;
  return dt.toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Parses one date phrase; the year defaults to today's. */
function parseDate(phrase: string, today: string): string | undefined {
  const p = phrase.trim().toLowerCase();
  if (p.startsWith("today")) return today;
  if (p.startsWith("tomorrow")) return addDays(today, 1);
  if (p.startsWith("yesterday")) return addDays(today, -1);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(p);
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(p); // Indian order: day/month/year
  if (m) return iso(+m[3]!, +m[2]!, +m[1]!);
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?(?:,?\s+(\d{4}))?/.exec(p);
  if (m) {
    const month = MONTHS[m[2]!.slice(0, m[2]!.startsWith("sept") ? 4 : 3)];
    if (month) return iso(m[3] ? +m[3] : +today.slice(0, 4), month, +m[1]!);
  }
  return undefined;
}

const DATE_PHRASE =
  String.raw`(today|tomorrow|yesterday|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]{3,9}\.?(?:,?\s+\d{4})?)`;
const DISCHARGE_DATE = new RegExp(String.raw`\bdischarg(?:e|ed|ing)\b(?:\s+(?:date|on|is|was|will be))*\s*[:\-]?\s*` + DATE_PHRASE, "i");

const NAME_LABEL = /\b(?:patient(?:'s)?\s+name|name)\s*(?:is|:|-)?\s+([A-Z][A-Za-z.]*(?:\s+[A-Z][A-Za-z.]*){0,3})/;
const NAME_TITLE = /\b(?:Mrs|Ms|Smt|Shrimati|Kumari|Mr)\.?\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]*\.?){0,2})/;

// Spoken the natural way: "Priya Sharma, 98765 43210, Hindi, …". Two to four
// capitalised words opening the dictation, then a comma, with a phone soon after.
const NAME_LEAD = /^\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\s*,(?=[^.]{0,40}?(?:\+91|\b[6-9]\d{4}))/;
const NOT_A_NAME = /\b(Post|Patient|Doctor|Discharge|Tab|Tablet|Caesarean|Cesarean|Mother|Baby)\b/;

const PHONE = /(?<![\d+])(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;

const LANGUAGE_WORDS: Record<string, Language> = { hindi: "hi-IN", tamil: "ta-IN", kannada: "kn-IN", english: "en-IN" };
const LANGUAGE_CONTEXT = /\b(speak|speaks|speaking|language|bhasha|prefers?|preferred)\b/i;

export function extractPatientDetails(raw: string, today: string): PatientDetails {
  const text = stripAadhaar(raw);
  const out: PatientDetails = {};

  const lead = NAME_LEAD.exec(text)?.[1];
  const name = NAME_LABEL.exec(text)?.[1] ?? NAME_TITLE.exec(text)?.[1] ?? (lead && !NOT_A_NAME.test(lead) ? lead : undefined);
  if (name) {
    const clean = name.replace(/[,\s]+$/, "").trim();
    // A trailing word that is part of the sentence, not the name ("Asha K WhatsApp").
    const stop = /\s+(WhatsApp|Phone|Mobile|Contact|Age|Aged|Family|Discharged?|LSCS|Tab)\b.*$/;
    const finalName = clean.replace(stop, "").trim();
    if (finalName.length >= 2 && finalName.length <= 80) out.displayName = finalName;
  }

  for (const m of text.matchAll(PHONE)) {
    const phone = normalizeIndianPhone(m[0]);
    if (phone) {
      out.phone = phone;
      break;
    }
  }

  const discharge = DISCHARGE_DATE.exec(text);
  if (discharge?.[1]) {
    const date = parseDate(discharge[1], today);
    if (date) out.dischargeDate = date;
  }

  for (const sentence of text.split(/(?<=[.!?\n])\s+/)) {
    if (!LANGUAGE_CONTEXT.test(sentence)) continue;
    const word = /\b(hindi|tamil|kannada|english)\b/i.exec(sentence)?.[1]?.toLowerCase();
    if (word) {
      out.language = LANGUAGE_WORDS[word];
      break;
    }
  }

  return out;
}
