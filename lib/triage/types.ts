import { z } from "zod";

// What a check-in answer can contain. Every field is optional because the
// family may answer only part of a question; `null` means "asked, unclear".
export const CheckinAnswersSchema = z
  .object({
    fever: z.boolean().nullable().optional(),
    woundDischarge: z.boolean().nullable().optional(),
    woundRedness: z.boolean().nullable().optional(),
    bleeding: z.boolean().nullable().optional(),
    pain: z.number().int().min(0).max(10).nullable().optional(),
    medicinesTaken: z.boolean().nullable().optional(),
    // condition-specific warning signs (dengue, fever/malaria, fracture, pregnancy)
    gumBleeding: z.boolean().nullable().optional(),
    vomiting: z.boolean().nullable().optional(),
    abdominalPain: z.boolean().nullable().optional(),
    drowsy: z.boolean().nullable().optional(),
    breathless: z.boolean().nullable().optional(),
    numbness: z.boolean().nullable().optional(),
    swelling: z.boolean().nullable().optional(),
    babyMovementReduced: z.boolean().nullable().optional(),
    vaginalBleeding: z.boolean().nullable().optional(),
    headacheVision: z.boolean().nullable().optional(),
    cough: z.boolean().nullable().optional(),
    // heart, diabetes and stomach-infection follow-up
    chestPain: z.boolean().nullable().optional(),
    lowSugar: z.boolean().nullable().optional(),
    highSugar: z.boolean().nullable().optional(),
    looseMotions: z.boolean().nullable().optional(),
    lessUrine: z.boolean().nullable().optional(),
  })
  .strict();
export type CheckinAnswers = z.infer<typeof CheckinAnswersSchema>;
export type AnswerField = keyof CheckinAnswers;

export const LEVELS = ["green", "amber", "red"] as const;
export type Level = (typeof LEVELS)[number];

const FieldSchema = z.enum([
  "fever",
  "woundDischarge",
  "woundRedness",
  "bleeding",
  "pain",
  "medicinesTaken",
  "gumBleeding",
  "vomiting",
  "abdominalPain",
  "drowsy",
  "breathless",
  "numbness",
  "swelling",
  "babyMovementReduced",
  "vaginalBleeding",
  "headacheVision",
  "cough",
  "chestPain",
  "lowSugar",
  "highSugar",
  "looseMotions",
  "lessUrine",
]);
export const ANSWER_FIELDS = FieldSchema.options;

export const ConditionSchema = z
  .object({
    field: FieldSchema,
    op: z.enum(["eq", "gte", "lte"]),
    value: z.union([z.boolean(), z.number().int().min(0).max(10)]),
    // true = test the PREVIOUS check-in's answer (e.g. fever two check-ins running).
    prev: z.literal(true).optional(),
  })
  .strict();
export type Condition = z.infer<typeof ConditionSchema>;

export const RuleSchema = z
  .object({
    id: z.string().regex(/^[A-Z][0-9]+$/),
    level: z.enum(["red", "amber"]),
    // All conditions must hold.
    all: z.array(ConditionSchema).min(1),
    // Fires only from this day after discharge (pain on day 2 is normal; on day 8 it is not).
    minDay: z.number().int().min(0).max(60).optional(),
    reason: z.string().min(3),
  })
  .strict();
export type Rule = z.infer<typeof RuleSchema>;

export const RulebookSchema = z
  .object({
    procedure: z.string(),
    version: z.string(),
    signedBy: z.string().min(1),
    signedOn: z.iso.date(),
    // Fields that must be answered before a check-in can be called green.
    required: z.array(FieldSchema).min(1),
    rules: z.array(RuleSchema).min(1),
  })
  .strict();
export type Rulebook = z.infer<typeof RulebookSchema>;

export type TriageResult =
  | { status: "complete"; level: Level; firedRules: string[]; reasons: string[] }
  | { status: "needs_more"; missing: AnswerField[]; firedRules: string[] };
