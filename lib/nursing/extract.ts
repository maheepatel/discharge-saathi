import { allFields, type Field, type Template } from "./templates";

// Dictation -> template fields, by code only. Used on its own when no model is
// available (demo, quota, outage) and to check what a model returns. It never
// invents: a field stays empty unless its words were said, and a spoken number
// outside the field's plausible range is listed as unclear, not filled.

export type Values = Record<string, string>;
export type Extracted = { values: Values; unclear: string[] };

const DEVANAGARI = "०१२३४५६७८९";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** Lowercase, Devanagari digits to 0-9, "45,000" to "45000". */
export function normalise(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d)))
    .replace(/(\d),(?=\d{3}\b)/g, "$1")
    .replace(/[ \t]+/g, " ");
}

/** Clauses: sentences, lines, semicolons and commas (a dictated list of readings is comma-separated). */
export function clauses(text: string): string[] {
  return normalise(text)
    .split(/\.(?!\d)|(?<!\d)\.|[;\n!?]|,(?!\d)|\s+-\s+|\band then\b/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 1);
}

function aliasRe(word: string): RegExp {
  const w = esc(word.trim());
  const start = /^\w/.test(word.trim()) ? "\\b" : "";
  // Short words ("hr", "rr", "iv", "sat") must stand alone; longer ones may start a word ("breast" in "breastfeeding").
  const finish = /\w$/.test(word.trim()) && !/ $/.test(word) && word.trim().length < 5 ? "\\b" : "";
  return new RegExp(`${start}${w}${finish}`, "i");
}

function multiplier(rest: string): number {
  if (/^\s*(k|thousand|hazaar|hazar)\b/i.test(rest)) return 1000;
  if (/^\s*(lakh|lac|lakhs)\b/i.test(rest)) return 100000;
  return 1;
}

function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

/** A number spoken after one of the field's words, e.g. "pulse is 88", "platelets 45k". */
export function findNumber(clause: string, field: Field): { value: string | null; outOfRange?: string } {
  // Words said after the number: "8 units", "3 wet nappies".
  for (const word of field.after ?? []) {
    const m = new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${aliasRe(word).source}`, "i").exec(clause);
    if (!m) continue;
    const n = Number(m[1]);
    if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) return { value: null, outOfRange: `${field.label}: ${m[1]}` };
    return { value: trimNum(n) };
  }
  for (const word of [...field.say].sort((a, b) => b.length - a.length)) {
    const m = new RegExp(`${aliasRe(word).source}[^\\d\\n]{0,18}?(\\d+(?:\\.\\d+)?)`, "i").exec(clause);
    if (!m) continue;
    const between = clause.slice(m.index + m[0].length - m[1]!.length - 18 < 0 ? 0 : m.index, m.index + m[0].length - m[1]!.length);
    if (/\b(no|not|nil)\s*$/i.test(between)) continue;
    const after = clause.slice(m.index + m[0].length);
    let n = Number(m[1]) * multiplier(after);
    // "temperature 101" means °F; "38.5" means °C. Keep what was said, add the unit.
    if (field.key === "temp") {
      const unit = /^\s*(°?\s*c\b|celsius|centigrade)/i.test(after) ? "°C" : /^\s*(°?\s*f\b|fahrenheit)/i.test(after) ? "°F" : n > 45 ? "°F" : "°C";
      if ((unit === "°C" && (n < 30 || n > 45)) || (unit === "°F" && (n < 86 || n > 113))) return { value: null, outOfRange: `${field.label}: ${m[1]}` };
      return { value: `${trimNum(n)} ${unit}` };
    }
    // "pain 6 by 10" / "6/10": keep the 6.
    if (field.key === "pain" && n > 10) n = Number(m[1]);
    if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) return { value: null, outOfRange: `${field.label}: ${m[1]}${after.match(/^\s*(k|lakh)/i)?.[0] ?? ""}` };
    return { value: trimNum(n) };
  }
  return { value: null };
}

/** "BP 120/80", "BP 120 by 80", "blood pressure is 130 over 90". */
export function findBp(clause: string, field: Field): { value: string | null; outOfRange?: string } {
  for (const word of field.say) {
    const m = new RegExp(`${aliasRe(word).source}[^\\d\\n]{0,15}?(\\d{2,3})\\s*(?:\\/|by|over|upon|on|x|\\\\)\\s*(\\d{2,3})`, "i").exec(clause);
    if (!m) continue;
    const s = Number(m[1]), d = Number(m[2]);
    if (s < 50 || s > 280 || d < 20 || d > 180 || d >= s) return { value: null, outOfRange: `${field.label}: ${m[1]}/${m[2]}` };
    return { value: `${s}/${d}` };
  }
  return { value: null };
}

/** The option whose spoken words match the most text (so "no history of fall" beats "history of fall"). */
export function findChoice(clause: string, field: Field): string | null {
  let best: { label: string; len: number } | null = null;
  for (const o of field.options ?? []) {
    for (const word of o.say) {
      if (aliasRe(word).test(clause) && (!best || word.length > best.len)) best = { label: o.label, len: word.length };
    }
  }
  return best?.label ?? null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function extractByRules(text: string, template: Template): Extracted {
  const fields = allFields(template);
  const values: Values = {};
  const unclear: string[] = [];
  const texts: Record<string, string[]> = {};
  const leftovers: string[] = [];
  const hasRemarks = fields.some((x) => x.key === "remarks");

  for (const clause of clauses(text)) {
    let used = false;
    for (const field of fields) {
      if (field.kind === "number" || field.kind === "bp") {
        const r = field.kind === "bp" ? findBp(clause, field) : findNumber(clause, field);
        if (r.value && !values[field.key]) { values[field.key] = r.value; used = true; }
        else if (r.value) used = true;
        else if (r.outOfRange) { unclear.push(`${r.outOfRange} (outside the usual range, check it)`); used = true; }
      } else if (field.kind === "choice") {
        const c = findChoice(clause, field);
        if (c) { if (!values[field.key]) values[field.key] = c; used = true; }
      }
    }
    // One clause feeds at most one text field: the first whose words it uses.
    const textField = fields.find((x) => x.kind === "text" && x.key !== "remarks" && x.say.some((w) => aliasRe(w).test(clause)));
    if (textField) { (texts[textField.key] ??= []).push(cap(clause)); used = true; }
    if (!used) leftovers.push(cap(clause));
  }
  for (const [k, list] of Object.entries(texts)) values[k] = list.join(". ");
  if (leftovers.length) {
    if (hasRemarks) values.remarks = leftovers.join(". ");
    else unclear.push(...leftovers.map((l) => `Not placed: ${l}`));
  }
  return { values, unclear };
}

/**
 * A model's answer, checked field by field: numbers must parse and sit in
 * range, BP must look like 120/80, a choice must be one of the options. Any
 * field the model left empty or got wrong falls back to the rules' value.
 */
export function mergeChecked(template: Template, model: Values, rules: Extracted): Extracted {
  const out: Values = { ...rules.values };
  const unclear = [...rules.unclear];
  for (const field of allFields(template)) {
    const v = model[field.key]?.trim();
    if (!v) continue;
    if (field.kind === "choice") {
      const opt = field.options?.find((o) => o.label.toLowerCase() === v.toLowerCase());
      if (opt) out[field.key] = opt.label;
      continue;
    }
    if (field.kind === "bp") {
      const m = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(v);
      if (m && Number(m[2]) < Number(m[1])) out[field.key] = `${m[1]}/${m[2]}`;
      continue;
    }
    if (field.kind === "number") {
      const n = Number.parseFloat(v.replace(/,/g, ""));
      if (!Number.isFinite(n)) continue;
      if (field.key === "temp") {
        const unit = /c\b|celsius/i.test(v) ? "°C" : /f\b|fahrenheit/i.test(v) ? "°F" : n > 45 ? "°F" : "°C";
        out[field.key] = `${trimNum(n)} ${unit}`;
        continue;
      }
      if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) continue;
      out[field.key] = trimNum(n);
      continue;
    }
    out[field.key] = v.slice(0, 2000);
  }
  return { values: out, unclear };
}
