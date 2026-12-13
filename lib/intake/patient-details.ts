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

// Dictation comes out in any case ("patient name lakshmi devi") and in many
// phrasings, so names are found by the words around them, not by capitals.
const W = String.raw`[\p{L}][\p{L}.'-]*`;
const NAME_WORDS = String.raw`(${W}(?:\s+${W}){0,3})`;
// Strongest first: an explicit "name", then a title, then softer cues.
const NAME_CUES: RegExp[] = [
  new RegExp(String.raw`\b(?:patient(?:'s)?\s+name|name\s+of\s+(?:the\s+)?patient|patient\s+is\s+named|name)\b\s*(?:is|was|:|-|,)?\s*` + NAME_WORDS, "giu"),
  new RegExp(String.raw`\b(?:mrs|ms|smt|shrimati|kumari|mr|shri|baby\s+of)\b\.?\s+` + NAME_WORDS, "giu"),
  new RegExp(String.raw`\b(?:summary|discharging|discharge\s+of|this\s+is|patient)\b\s*(?:for|of|is|:|-|,)?\s*` + NAME_WORDS, "giu"),
];
// Spoken the natural way: "Priya Sharma, 98765 43210" or "Ramesh Kumar, 45 year old".
const NAME_LEAD = new RegExp(String.raw`^\s*${NAME_WORDS}\s*,(?=[^.]{0,40}?(?:\+91|\b[6-9]\d{4}|\b\d{1,3}\s*(?:years?|yrs?|year-old)|\b(?:male|female)\b))`, "u");
// A name ends where the sentence moves on: a number, a detail or a clinical word.
const NAME_END = /^(whatsapp|phone|mobile|number|contact|no|age|aged|years?|yrs?|old|year-old|male|female|man|woman|boy|girl|family|discharged?|discharging|admitted|diagnosis|diagnosed|with|from|for|after|and|speaks?|language|lscs|tab|tablet|was|is|has|had|on|today|in|at|who|the)$/i;
// Words that can follow a cue but are never a name ("patient was admitted").
const NOT_A_NAME = /^(a|an|the|is|was|has|had|came|presented|admitted|discharged?|summary|patient|doctor|post|tab|tablet|caesarean|cesarean|mother|baby|female|male|with|for|of|being|going|stable|fine|dengue|fever|malaria|now|here|my|our|your|his|her|their|this|that|name|details|number|whatsapp|medicines?|medications?|meds|drugs?|discharge|diagnosis|care|plan|treatment|advice|instructions|report|case|history|investigations?|condition|vitals)$/i;

function titleCase(word: string): string {
  return word.length <= 2 && word.endsWith(".") ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Cuts a candidate at the first word that ends a name; undefined if nothing name-like is left. */
function cleanName(candidate: string | undefined): string | undefined {
  if (!candidate) return undefined;
  const words: string[] = [];
  for (const raw of candidate.split(/\s+/)) {
    const bare = raw.replace(/^[.'-]+|[.'-]+$/g, "");
    if (!bare || NAME_END.test(bare) || /\d/.test(bare)) break;
    words.push(bare.length === 1 && raw.endsWith(".") ? `${bare}.` : bare); // keep the dot of an initial: "Asha K."
    if (/[.]$/.test(raw) && raw.length > 2) break; // "Kumar." ends the sentence
  }
  if (words.length === 0 || NOT_A_NAME.test(words[0]!)) return undefined;
  const name = words.map(titleCase).join(" ");
  return name.length >= 2 && name.length <= 80 ? name : undefined;
}

export function findName(text: string): string | undefined {
  for (const cue of NAME_CUES) {
    for (const m of text.matchAll(cue)) {
      const name = cleanName(m[1]);
      if (name) return name;
    }
  }
  return cleanName(NAME_LEAD.exec(text)?.[1]);
}

const PHONE = /(?<![\d+])(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;

const LANGUAGE_WORDS: Record<string, Language> = { hindi: "hi-IN", tamil: "ta-IN", kannada: "kn-IN", english: "en-IN" };
const LANGUAGE_CONTEXT = /\b(speak|speaks|speaking|language|bhasha|prefers?|preferred)\b/i;

export function extractPatientDetails(raw: string, today: string): PatientDetails {
  const text = stripAadhaar(raw);
  const out: PatientDetails = {};

  const name = findName(text);
  if (name) out.displayName = name;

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
