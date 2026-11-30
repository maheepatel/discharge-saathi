import { z } from "zod";
import type { Language } from "@/lib/config/constants";

// Benefit answers come ONLY from this cited table. The model's job is limited
// to picking an intent from BENEFIT_INTENTS; it never writes the answer.

export const BENEFIT_INTENTS = [
  "pmjay_extra_charge",
  "insurance_post_discharge",
  "insurance_discharge_delay",
  "no_scheme_infection",
  "records_access",
  "pharmacy_choice",
  "govt_csection_free",
  "unknown",
] as const;
export type BenefitIntent = (typeof BENEFIT_INTENTS)[number];

// Hindi, Tamil and English are required. Kannada is optional until a reviewed
// translation exists; a missing language falls back to English.
const Localized = z
  .object({
    "hi-IN": z.string().min(10),
    "ta-IN": z.string().min(10),
    "en-IN": z.string().min(10),
    "kn-IN": z.string().min(10).optional(),
  })
  .strict();
type LocalizedText = z.infer<typeof Localized>;

function pick(t: LocalizedText, lang: Language): { text: string; language: Language } {
  const text = t[lang];
  return text ? { text, language: lang } : { text: t["en-IN"], language: "en-IN" };
}


const EntrySchema = z
  .object({
    intent: z.enum(BENEFIT_INTENTS).exclude(["unknown"]),
    certainty: z.enum(["high", "depends", "never_promise"]),
    helpline: z.enum(["pmjay", "insurance", "consumer", "emergency"]),
    source: z.string().min(5),
    sourceUrl: z.url(),
    answer: Localized,
  })
  .strict();

export const BenefitsTableSchema = z
  .object({
    version: z.string(),
    reviewedOn: z.iso.date(),
    reviewNote: z.string(),
    helplines: z.record(z.string(), z.string().regex(/^\d{3,6}$/)),
    entries: z.array(EntrySchema).min(1),
    fallback: Localized,
  })
  .strict();
export type BenefitsTable = z.infer<typeof BenefitsTableSchema>;

export type BenefitAnswer = {
  intent: BenefitIntent;
  text: string;
  source: string | null;
  sourceUrl: string | null;
  certainty: "high" | "depends" | "never_promise" | "fallback";
  /** The language the text is actually in (English when a translation is missing). */
  language: Language;
};

export function parseBenefitsTable(raw: unknown): BenefitsTable {
  const table = BenefitsTableSchema.parse(raw);
  const seen = new Set<string>();
  for (const e of table.entries) {
    if (seen.has(e.intent)) throw new Error(`Duplicate benefit intent ${e.intent}`);
    seen.add(e.intent);
  }
  return table;
}

export function lookupBenefit(table: BenefitsTable, intent: BenefitIntent, lang: Language): BenefitAnswer {
  const entry = intent === "unknown" ? undefined : table.entries.find((e) => e.intent === intent);
  if (!entry) {
    return { intent: "unknown", ...pick(table.fallback, lang), source: null, sourceUrl: null, certainty: "fallback" };
  }
  return {
    intent: entry.intent,
    ...pick(entry.answer, lang),
    source: entry.source,
    sourceUrl: entry.sourceUrl,
    certainty: entry.certainty,
  };
}
