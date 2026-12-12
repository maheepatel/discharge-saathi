import { emptyPlanFields, type PlanFields } from "@/lib/ai/schemas";
import { allergiesIn, conditionsIn, dietIn } from "@/lib/intake/summary-checklist";

// DEMO_MODE stand-in for Claude: a small keyword reader that finds common
// post-C-section medicines and dates. Marks the whole plan uncertain so the
// nurse checks every field. Never used when a real key is configured.

const KNOWN_MEDICINES = [
  "paracetamol",
  "cefuroxime",
  "cefixime",
  "amoxicillin",
  "metronidazole",
  "ondansetron",
  "pantoprazole",
  "ibuprofen",
  "diclofenac",
  "iron",
  "calcium",
  "folic acid",
] as const;

const FREQUENCY: Record<string, string> = {
  od: "once a day",
  bd: "twice a day",
  tds: "three times a day",
  qid: "four times a day",
  sos: "only when needed",
};

const C_SECTION = /\b(lscs|c-?section|caesarean|cesarean)\b/i;

export function demoExtractPlan(text: string): PlanFields {
  const fields = emptyPlanFields();
  if (C_SECTION.test(text)) fields.procedure = "c-section";

  const lower = text.toLowerCase();
  for (const med of KNOWN_MEDICINES) {
    const at = lower.indexOf(med);
    if (at === -1) continue;
    // Look at the rest of this sentence only.
    const tail = lower.slice(at, at + 120).split(/[.;\n]/)[0] ?? "";
    const dose = /(\d+(?:\.\d+)?)\s?(mg|mcg|g|ml)\b/.exec(tail);
    const freq = /\b(od|bd|tds|qid|sos)\b/.exec(tail);
    const days = /(\d{1,3})\s?days?\b/.exec(tail);
    fields.medicines.push({
      name: med.charAt(0).toUpperCase() + med.slice(1),
      dose: dose ? `${dose[1]} ${dose[2]}` : null,
      frequency: freq?.[1] ? (FREQUENCY[freq[1]] ?? null) : null,
      days: days?.[1] ? Number(days[1]) : null,
    });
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
