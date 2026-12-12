import { z } from "zod";
import type { AnswerField, Rulebook, CheckinAnswers, Level } from "@/lib/triage/types";
import { triage, type TriageContext } from "@/lib/triage/rules-engine";

// The voice agent's brain, as pure code. The model only turns words into the
// answer form below; this file and the signed rulebook decide what happens.

// What the model fills (strict, every key present). "not_said" ≠ "no".
const YesNo = z.enum(["yes", "no", "not_said"]);
export const AnswerExtractionSchema = z.object({
  fever: YesNo.describe("Fever or feeling hot / bukhaar / kaichal / jwara"),
  woundDischarge: YesNo.describe("Fluid, pus or wetness from the stitches"),
  woundRedness: YesNo.describe("Redness or swelling around the stitches"),
  bleeding: YesNo.describe("Bleeding from the wound or anywhere else"),
  pain: z.number().int().nullable().describe("Pain 0-10 if a number was said; null if not said"),
  medicinesTaken: YesNo.describe("Taking the medicines as advised"),
  gumBleeding: YesNo.describe("Bleeding from the gums or nose / masoodon se khoon"),
  vomiting: YesNo.describe("Vomiting again and again / ulti"),
  abdominalPain: YesNo.describe("Severe stomach or belly pain / pet mein tez dard"),
  drowsy: YesNo.describe("Very drowsy, sleepy or confused"),
  breathless: YesNo.describe("Trouble breathing / saans lene mein takleef"),
  numbness: YesNo.describe("Numbness or tingling, or cold / pale / blue fingers or toes"),
  swelling: YesNo.describe("Sudden swelling of a limb, face, hands or feet"),
  babyMovementReduced: YesNo.describe("Pregnancy: the baby is moving less than usual (yes = moving less)"),
  vaginalBleeding: YesNo.describe("Bleeding or fluid leaking from the vagina"),
  headacheVision: YesNo.describe("Severe headache or blurred vision"),
  cough: YesNo.describe("Cough, cold or sore throat / khansi / irumal / kemmu"),
  chestPain: YesNo.describe("Chest pain, pressure or tightness / seene mein dard"),
  lowSugar: YesNo.describe("Low sugar signs: sweating, shaking, dizziness, fainting, sugar below 70 / chakkar, pasina"),
  highSugar: YesNo.describe("High sugar: sugar reading above 300, or very thirsty and passing urine very often"),
  looseMotions: YesNo.describe("Loose motions / diarrhoea many times a day, or blood in stool / dast, patle dast"),
  lessUrine: YesNo.describe("Passing very little urine or very dry mouth (dehydration) / peshab kam"),
});
export type AnswerExtraction = z.infer<typeof AnswerExtractionSchema>;

const YES_NO_FIELDS = [
  "fever", "woundDischarge", "woundRedness", "bleeding", "medicinesTaken", "gumBleeding", "vomiting", "abdominalPain",
  "drowsy", "breathless", "numbness", "swelling", "babyMovementReduced", "vaginalBleeding", "headacheVision", "cough",
  "chestPain", "lowSugar", "highSugar", "looseMotions", "lessUrine",
] as const;

/** Model output → rule-engine answers. Out-of-range pain is dropped, not guessed. */
export function toCheckinAnswers(x: AnswerExtraction): CheckinAnswers {
  const out: CheckinAnswers = {};
  const yn = (v: "yes" | "no" | "not_said") => (v === "yes" ? true : v === "no" ? false : undefined);
  for (const k of YES_NO_FIELDS) {
    const v = yn(x[k]);
    if (v !== undefined) out[k] = v;
  }
  if (x.pain !== null && Number.isInteger(x.pain) && x.pain >= 0 && x.pain <= 10) out.pain = x.pain;
  return out;
}

export type Conversation = { answers: CheckinAnswers; asks: number; startedAt: number; done: boolean };

export type Turn =
  | { kind: "ask"; missing: AnswerField[]; answers: CheckinAnswers }
  | { kind: "done"; level: Level; rules: string[]; reasons: string[]; answers: CheckinAnswers };

/** One family reply → the next step. Emergency words are red at once. */
export function nextTurn(
  book: Rulebook,
  convo: Conversation,
  newAnswers: CheckinAnswers,
  emergency: boolean,
  context: Pick<TriageContext, "day" | "previous"> = {},
): Turn {
  const answers = { ...convo.answers, ...newAnswers };
  // Ask again at most once; after that, unanswered becomes amber (finalAttempt).
  const r = triage(book, answers, { emergency, finalAttempt: convo.asks >= 2, ...context });
  if (r.status === "needs_more") {
    return { kind: "ask", missing: r.missing, answers };
  }
  return { kind: "done", level: r.level, rules: r.firedRules, reasons: r.reasons, answers };
}
