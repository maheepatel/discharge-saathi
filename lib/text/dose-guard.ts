import { doseCode } from "@/lib/text/dose-code";

// Dose-guard: a code check on every dictated or extracted medicine, before
// the nurse approves. Speech and models slip on numbers ("650" heard as
// "6500", "100.4" as "104"; research E1), and no prompt can see a slip the
// transcript itself contains. A fixed table of usual adult single doses
// catches the dangerous ones: 10x slips, mg/g mix-ups, too many times a day.
//
// It never changes the plan. It raises warnings; the nurse must confirm them
// before Approve & print goes through. Usual ADULT ranges only (paediatric
// doses are weight-based and look "low" here: that warning says so).
// ⚠️ Ranges need a pharmacist's sign-off before real use.

type Range = { min: number; max: number; maxDaily?: number };

// mg per single dose (usual adult range) and max per day where it matters.
const RANGES: Array<[RegExp, Range]> = [
  [/paracetamol|acetaminophen|\bdolo\b|calpol|crocin|\bpcm\b/i, { min: 250, max: 1000, maxDaily: 4000 }],
  [/ibuprofen|brufen/i, { min: 200, max: 800, maxDaily: 2400 }],
  [/aceclofenac/i, { min: 100, max: 100, maxDaily: 200 }],
  [/diclofenac/i, { min: 25, max: 75, maxDaily: 150 }],
  [/tramadol/i, { min: 50, max: 100, maxDaily: 400 }],
  [/amoxicillin|amoxycillin|augmentin|amox/i, { min: 250, max: 1000 }],
  [/azithromycin|azithral/i, { min: 250, max: 500 }],
  [/cefixime/i, { min: 100, max: 400 }],
  [/cefuroxime/i, { min: 250, max: 500 }],
  [/cefpodoxime/i, { min: 100, max: 200 }],
  [/ciprofloxacin/i, { min: 250, max: 750 }],
  [/levofloxacin/i, { min: 250, max: 750 }],
  [/metronidazole|flagyl/i, { min: 200, max: 800 }],
  [/doxycycline/i, { min: 100, max: 200 }],
  [/pantoprazole|\bpan\b/i, { min: 20, max: 40 }],
  [/omeprazole/i, { min: 10, max: 40 }],
  [/rabeprazole/i, { min: 10, max: 20 }],
  [/ondansetron/i, { min: 4, max: 8 }],
  [/domperidone/i, { min: 10, max: 10 }],
  [/cetirizine/i, { min: 5, max: 10 }],
  [/levocetirizine/i, { min: 5, max: 5 }],
  [/montelukast/i, { min: 4, max: 10 }],
  [/metformin/i, { min: 250, max: 1000, maxDaily: 2550 }],
  [/amlodipine/i, { min: 2.5, max: 10 }],
  [/atorvastatin/i, { min: 10, max: 80 }],
  [/prednisolone/i, { min: 5, max: 60 }],
  [/folic acid/i, { min: 0.4, max: 5 }],
  [/ferrous|iron/i, { min: 60, max: 200 }],
];

export type DoseWarning = { index: number; name: string; message: string };
type Med = { name: string; dose: string | null; frequency: string | null };

/** "500 mg" → 500, "1 g" → 1000, "0.5g" → 500, "400 mcg" → 0.4. Null without a unit. */
export function doseInMg(dose: string | null): { mg: number; unit: "mg" | "g" | "mcg" } | null {
  const m = /(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|gm|gram|grams)\b/i.exec(dose ?? "");
  if (!m) return null;
  const n = Number(m[1]);
  const u = m[2]!.toLowerCase();
  if (u === "mg") return { mg: n, unit: "mg" };
  if (u === "mcg" || u === "µg") return { mg: n / 1000, unit: "mcg" };
  return { mg: n * 1000, unit: "g" };
}

/** How many times a day, from the frequency (1-0-1 → 2). Null when not stated. */
export function timesPerDay(frequency: string | null): number | null {
  const code = doseCode(frequency).code;
  if (code && /^[01](-[01]){2,3}$/.test(code)) return code.split("-").filter((x) => x === "1").length;
  const f = (frequency ?? "").toLowerCase();
  const every = /every\s+(\d+)\s*(h|hr|hrs|hour|hours)\b/.exec(f);
  if (every) return Math.floor(24 / Number(every[1]));
  const times = /(\d+)\s*times\s*(a|per)\s*day/.exec(f);
  return times ? Number(times[1]) : null;
}

const fmt = (mg: number) => (mg >= 1000 && mg % 1000 === 0 ? `${mg / 1000} g` : `${mg} mg`);

export function doseWarnings(medicines: readonly Med[]): DoseWarning[] {
  const out: DoseWarning[] = [];
  medicines.forEach((m, index) => {
    const add = (message: string) => out.push({ index, name: m.name, message });
    const times = timesPerDay(m.frequency);
    if (times !== null && times > 6) add(`${times} times a day is unusual: check the frequency.`);
    const parsed = doseInMg(m.dose);
    if (!parsed) return;
    if (parsed.unit === "g" && parsed.mg >= 50_000) add(`${m.dose} looks like milligrams said as grams.`);
    const range = RANGES.find(([re]) => re.test(m.name))?.[1];
    if (!range) return;
    if (parsed.mg > range.max) {
      const tenth = parsed.mg / 10;
      const hint = tenth >= range.min && tenth <= range.max ? ` Did the doctor say ${fmt(tenth)}?` : "";
      add(`${fmt(parsed.mg)} is above the usual adult single dose (up to ${fmt(range.max)}).${hint}`);
    } else if (parsed.mg < range.min) {
      add(`${fmt(parsed.mg)} is below the usual adult dose (${fmt(range.min)}+). Fine for a child; check for an adult.`);
    }
    if (range.maxDaily && times && parsed.mg * times > range.maxDaily) {
      add(`${fmt(parsed.mg)} × ${times} a day = ${fmt(parsed.mg * times)}, above the usual daily maximum of ${fmt(range.maxDaily)}.`);
    }
  });
  return out;
}

// Allergy clash: a medicine whose name or drug family matches an allergy the
// clinician recorded ("Penicillin: rash" vs Amoxicillin). Code, not AI; it
// raises a warning the nurse must confirm, like a dose warning.
const FAMILIES: Array<[RegExp, RegExp]> = [
  [/penicillin|amoxi|ampicillin/i, /amoxicillin|amoxycillin|augmentin|ampicillin|cloxacillin|penicillin|piperacillin|\bamox\b/i],
  [/sulfa|sulpha|sulfonamide/i, /sulfamethoxazole|cotrimoxazole|co-trimoxazole|septran|bactrim|sulfasalazine/i],
  [/nsaid|ibuprofen|diclofenac|aspirin|painkiller/i, /ibuprofen|brufen|diclofenac|aceclofenac|naproxen|aspirin|ketorolac|mefenamic/i],
  [/cephalospor|cef/i, /cefixime|cefuroxime|cefpodoxime|ceftriaxone|cephalexin|cefadroxil/i],
  [/quinolone|cipro|levoflox|oflox/i, /ciprofloxacin|levofloxacin|ofloxacin|norfloxacin|moxifloxacin/i],
  [/macrolide|azithro|erythro|clarithro/i, /azithromycin|erythromycin|clarithromycin|azithral/i],
  [/paracetamol|acetaminophen/i, /paracetamol|acetaminophen|dolo|calpol|crocin/i],
  [/metronidazole|flagyl/i, /metronidazole|flagyl|tinidazole/i],
];

export function allergyWarnings(medicines: readonly Med[], allergies: readonly string[] = []): DoseWarning[] {
  const real = allergies.filter((a) => !/no known|nkda|\bnil\b|^none$/i.test(a.trim()));
  const out: DoseWarning[] = [];
  medicines.forEach((m, index) => {
    for (const a of real) {
      const word = a.split(/[:(,-]/)[0]!.trim();
      const sameName = word.length >= 4 && m.name.toLowerCase().includes(word.toLowerCase());
      const family = FAMILIES.some(([allergy, drug]) => allergy.test(a) && drug.test(m.name));
      if (sameName || family) {
        out.push({ index, name: m.name, message: `Recorded allergy "${a}". Check this medicine with the doctor before approving.` });
        break;
      }
    }
  });
  return out;
}
