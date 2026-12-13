import { emptyPlanFields, type PlanFields } from "@/lib/ai/schemas";
import { allergiesIn, conditionsIn, dietIn } from "@/lib/intake/summary-checklist";

// DEMO_MODE stand-in for AI: reads common Indian generic & brand medicines,
// spoken dose codes ("one-zero-one", "1-1-1") and durations without needing an API key.
const KNOWN_MEDICINES: Array<[RegExp, string, string | null]> = [
  [/\bdolo(?:\s*650)?\b/i, "Dolo 650 (Paracetamol)", "650 mg"],
  [/\b(?:crocin|calpol)\b/i, "Paracetamol", null],
  [/\bparacetamol\b/i, "Paracetamol", null],
  [/\b(?:augmentin|amoxiclav)\b/i, "Amoxiclav", null],
  [/\bamox[iy]cillin\b/i, "Amoxicillin", null],
  [/\bcefuroxime\b/i, "Cefuroxime", null],
  [/\bcefixime\b/i, "Cefixime", null],
  [/\b(?:azithral|azithromycin)\b/i, "Azithromycin", null],
  [/\bmetronidazole\b/i, "Metronidazole", null],
  [/\bondansetron\b/i, "Ondansetron", null],
  [/\bpan\s*-?\s*40\b/i, "Pantoprazole", "40 mg"],
  [/\bpantoprazole\b/i, "Pantoprazole", null],
  [/\bibuprofen\b/i, "Ibuprofen", null],
  [/\bdiclofenac\b/i, "Diclofenac", null],
  [/\baceclofenac\b/i, "Aceclofenac", null],
  [/\bprednisolone\b/i, "Prednisolone", null],
  [/\bmetformin\b/i, "Metformin", null],
  [/\bors\b/i, "ORS", "1 sachet"],
  [/\biron\b/i, "Iron", null],
  [/\bcalcium\b/i, "Calcium", null],
  [/\bfolic acid\b/i, "Folic acid", null],
];

const FREQUENCY: Record<string, string> = {
  od: "once a day",
  bd: "twice a day",
  tds: "three times a day",
  qid: "four times a day",
  sos: "only when needed",
};

const WORD_NUM: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9", ten: "10", fourteen: "14",
};

const C_SECTION = /\b(lscs|c-?section|caesarean|cesarean)\b/i;

function normalizeSpokenNumbers(s: string): string {
  return s
    .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|fourteen)\b/gi, (w) => WORD_NUM[w.toLowerCase()] ?? w)
    .replace(/\b([01])\s*[- ]\s*([01])\s*[- ]\s*([01])\b/g, "$1-$2-$3");
}

function parseFreq(tail: string): string | null {
  const code = /\b([01]-[01]-[01](?:-[01])?)\b/.exec(tail);
  if (code?.[1]) return code[1];
  const abbr = /\b(od|bd|tds|qid|sos)\b/i.exec(tail);
  if (abbr?.[1]) return FREQUENCY[abbr[1].toLowerCase()] ?? null;
  const plain = /\b(once a day|twice a day|three times a day|four times a day|before breakfast|at night|only when needed)\b/i.exec(tail);
  return plain?.[1] ? plain[1].toLowerCase() : null;
}

export function demoExtractPlan(text: string): PlanFields {
  const fields = emptyPlanFields();
  if (C_SECTION.test(text)) fields.procedure = "c-section";

  const norm = normalizeSpokenNumbers(text);
  for (const [re, label, defaultDose] of KNOWN_MEDICINES) {
    const matches = [...norm.matchAll(new RegExp(re.source, "gi"))];
    for (const m of matches) {
      const at = m.index ?? -1;
      if (at === -1) continue;
      const tail = norm.slice(at, at + 130).split(/[.;,\n]/)[0] ?? "";
      const dose = /(\d+(?:\.\d+)?)\s?(mg|mcg|g|ml)\b/i.exec(tail);
      const days = /(\d{1,3})\s?days?\b/i.exec(tail);
      fields.medicines.push({
        name: label,
        dose: dose ? `${dose[1]} ${dose[2]!.toLowerCase()}` : defaultDose,
        frequency: parseFreq(tail),
        days: days?.[1] ? Number(days[1]) : null,
      });
    }
  }
  const followUp = /(review|follow[- ]?up|opd)[^.]*?(\d{4}-\d{2}-\d{2})/i.exec(text);
  if (followUp?.[2]) fields.followUpDate = followUp[2];

  const sentences = text.split(/(?<=[.!?])\s+/);
  const isWarning = (s: string) => /\b(come back|return|report|call)\b.*\bif\b|\bwarning\b/i.test(s);
  fields.warningSigns = sentences.filter(isWarning).map((s) => s.trim());
  fields.woundCare = sentences
    .filter((s) => !isWarning(s) && /\b(dressing|suture|stitch|wound|tanke)\b/i.test(s))
    .map((s) => s.trim());
  fields.conditions = conditionsIn(text);
  fields.allergies = allergiesIn(text);
  fields.diet = dietIn(text);
  fields.notes = "Demo extraction (no AI key). Check every field against the original.";
  fields.uncertain = ["all"];
  return fields;
}
