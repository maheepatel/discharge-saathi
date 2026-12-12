// What a complete discharge summary mentions (doctor feedback, Dec 2026).
// Pure: ticks items off while the doctor dictates, and the offline (demo)
// extractor reuses the same patterns to fill conditions, allergies and diet.

export type ChecklistItem = { key: string; label: string; hint: string; re: RegExp };

export const SUMMARY_CHECKLIST: ChecklistItem[] = [
  { key: "diagnosis", label: "Diagnosis / surgery", hint: "“LSCS”, “dengue fever”, “appendectomy”", re: /diagnos|lscs|c-?section|caesarean|surgery|operat|ectomy|fracture|fever|dengue|typhoid|malaria|pneumonia|infection|delivery|बुखार|ऑपरेशन/i },
  { key: "medicines", label: "Medicines with dose", hint: "“Paracetamol 500 TDS five days”", re: /\b(tab|cap|syp|inj|tablet|capsule|syrup)\b|\d+\s?(mg|ml|mcg)\b|\b(od|bd|tds|qid|sos|hs)\b/i },
  { key: "conditions", label: "Long-term illnesses", hint: "“known diabetic, BP” or “no long-term illness”", re: /diabet|sugar|hypertens|\bbp\b|blood pressure|asthma|copd|thyroid|kidney|ckd|heart disease|cardiac|epilep|tb\b|tuberculosis|no (known )?(long[- ]term|chronic|co-?morbid)|comorbid|not a known/i },
  { key: "allergies", label: "Allergies", hint: "“allergic to penicillin” or “no known drug allergies”", re: /allerg|nkda|no known drug|drug reaction|reaction to/i },
  { key: "diet", label: "Food preference / diet", hint: "“vegetarian, diabetic diet, low salt”", re: /\b(veg|vegetarian|non[- ]?veg|eggetarian|jain|diet|food|khana|salt|sugar[- ]free|soft diet|liquids?|fluids?|protein|spicy|oily)\b/i },
  { key: "wound", label: "Wound / dressing care", hint: "“dressing on day 3, stitches day 7” or “no wound”", re: /dressing|wound|stitch|suture|incision|tanke|no wound/i },
  { key: "warning", label: "When to come back", hint: "“come back if fever, bleeding, pain”", re: /come back|return|report (to|if)|warning|danger|immediately|turant|emergency/i },
  { key: "followup", label: "Follow-up visit", hint: "“review in OPD on 7th” or “after one week”", re: /follow[- ]?up|review|opd|revisit|next visit|dikhana/i },
];

export function checklistStatus(text: string): { key: string; label: string; hint: string; done: boolean }[] {
  return SUMMARY_CHECKLIST.map(({ key, label, hint, re }) => ({ key, label, hint, done: re.test(text) }));
}

// ---- offline extraction of the three "pinned" lists -------------------------

const CONDITIONS: [RegExp, string][] = [
  [/type\s?1 diabet/i, "Type 1 diabetes"],
  [/diabet|\bsugar (patient|ki bimari)|\bdm\b/i, "Diabetes"],
  [/hypertens|\bhtn\b|high (bp|blood pressure)|\bbp patient/i, "Hypertension"],
  [/asthma/i, "Asthma"],
  [/copd/i, "COPD"],
  [/hypothyroid|thyroid/i, "Thyroid disorder"],
  [/\bckd\b|chronic kidney|kidney disease/i, "Chronic kidney disease"],
  [/heart disease|\bihd\b|\bcad\b|coronary/i, "Heart disease"],
  [/epilep|seizure disorder/i, "Epilepsy"],
  [/tuberculosis|\btb\b/i, "Tuberculosis"],
];

export function conditionsIn(text: string): string[] {
  if (/no (known )?(long[- ]term|chronic) (illness|disease)|no co-?morbid/i.test(text)) return ["No long-term illness"];
  const out: string[] = [];
  for (const [re, label] of CONDITIONS) if (re.test(text) && !out.some((x) => x.includes(label.split(" ").pop()!))) out.push(label);
  return out;
}

export function allergiesIn(text: string): string[] {
  if (/\bnkda\b|no known (drug )?allerg/i.test(text)) return ["No known drug allergies"];
  const out: string[] = [];
  for (const m of text.matchAll(/allerg(?:ic|y) (?:to )?([a-z][a-z -]{2,30}?)(?=[.,;\n]| and | with |$)/gi)) out.push(`${m[1]!.trim().replace(/^./, (c) => c.toUpperCase())}`);
  return [...new Set(out)].slice(0, 5);
}

const DIET: [RegExp, string][] = [
  [/\bjain\b/i, "Jain food"],
  [/non[- ]?veg/i, "Non-vegetarian"],
  [/eggetarian/i, "Eggetarian"],
  [/\b(pure )?veg(etarian)?\b(?![- ]?non)/i, "Vegetarian"],
  [/diabetic diet|no sugar|sugar[- ]free/i, "Diabetic diet: no sugar or sweets"],
  [/low salt|less salt|no (extra )?salt/i, "Low salt"],
  [/soft diet/i, "Soft diet"],
  [/liquid diet|liquids only/i, "Liquid diet"],
  [/plenty of (fluids|water|liquids)|(drink|take) (lots of|plenty of) (water|fluids)|oral fluids/i, "Plenty of fluids"],
  [/high protein|protein[- ]rich/i, "High-protein food"],
  [/(no|avoid) (spicy|oily|fried)/i, "Avoid spicy and oily food"],
];

export function dietIn(text: string): string[] {
  const out: string[] = [];
  for (const [re, label] of DIET) {
    if (label === "Vegetarian" && out.includes("Non-vegetarian")) continue;
    if (re.test(text)) out.push(label);
  }
  return out;
}
