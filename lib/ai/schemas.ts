import { z } from "zod";
import { LANGUAGES } from "@/lib/config/constants";
import { normalizeIndianPhone, stripAadhaar } from "@/lib/intake/sanitize";

// ---------------------------------------------------------------------------
// PlanFields: what Claude extracts from a discharge summary or dictation.
// The model schema stays simple (structured outputs supports a subset of JSON
// Schema). sanitizePlanFields() then applies the strict rules in code.
// ---------------------------------------------------------------------------

const MedicineSchema = z.object({
  name: z.string().describe("Medicine name as written, e.g. 'Paracetamol'"),
  dose: z.string().nullable().describe("Dose with unit, e.g. '500 mg'; null if not stated"),
  frequency: z.string().nullable().describe("In plain English, e.g. 'twice a day'; null if not stated"),
  days: z.number().int().nullable().describe("Number of days; null if not stated"),
});

export const PlanFieldsSchema = z.object({
  procedure: z.enum(["c-section", "other"]).describe("'c-section' for LSCS / caesarean, else 'other'"),
  dischargeDate: z.string().nullable().describe("YYYY-MM-DD if written in the text, else null"),
  medicines: z.array(MedicineSchema),
  woundCare: z.array(z.string()).describe("Wound and dressing instructions, one per item"),
  warningSigns: z.array(z.string()).describe("Signs that mean 'come back / call', as written"),
  activity: z.array(z.string()).describe("Diet, rest, lifting, bathing instructions"),
  followUpDate: z.string().nullable().describe("YYYY-MM-DD of the follow-up visit if written, else null"),
  followUpWith: z.string().nullable().describe("Who or which OPD to see at follow-up"),
  notes: z.string().nullable().describe("Anything else a nurse must see; null if nothing"),
  uncertain: z
    .array(z.string())
    .describe("Field names you could not read clearly or had to guess, e.g. 'medicines.1.dose'"),
});
export type PlanFields = z.infer<typeof PlanFieldsSchema>;

export function emptyPlanFields(): PlanFields {
  return {
    procedure: "other",
    dischargeDate: null,
    medicines: [],
    woundCare: [],
    warningSigns: [],
    activity: [],
    followUpDate: null,
    followUpWith: null,
    notes: null,
    uncertain: [],
  };
}

const LIMITS = { listItems: 20, item: 300, notes: 1000, name: 80 } as const;
const DOSAGE_FORM = /^\s*(?:tab|tablet|cap|capsule|syp|syrup|inj|injection)\.?\s+/i;

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function clip(s: string, max: number): string {
  const clean = stripAadhaar(s).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Second line of defence on model output: real dates only, bounded lengths,
 * no Aadhaar-shaped numbers, plausible durations. Anything dropped is added to
 * `uncertain` so the nurse sees it.
 */
export function sanitizePlanFields(input: PlanFields): PlanFields {
  const uncertain = new Set(input.uncertain.map((u) => clip(u, 60)));
  const date = (key: "dischargeDate" | "followUpDate") => {
    const v = input[key];
    if (v === null) return null;
    if (isRealDate(v)) return v;
    uncertain.add(key);
    return null;
  };
  const list = (xs: string[]) =>
    xs
      .slice(0, LIMITS.listItems)
      .map((x) => clip(x, LIMITS.item))
      .filter(Boolean);

  const medicines = input.medicines.slice(0, LIMITS.listItems).map((m, i) => {
    let days = m.days;
    if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) {
      uncertain.add(`medicines.${i}.days`);
      days = null;
    }
    return {
      // "Tab Paracetamol" → "Paracetamol": the form isn't part of the name.
      name: clip(m.name.replace(DOSAGE_FORM, ""), LIMITS.name),
      dose: m.dose === null ? null : clip(m.dose, LIMITS.name),
      frequency: m.frequency === null ? null : clip(m.frequency, LIMITS.name),
      days,
    };
  });

  return {
    procedure: input.procedure,
    dischargeDate: date("dischargeDate"),
    medicines: medicines.filter((m) => m.name.length > 0),
    woundCare: list(input.woundCare),
    warningSigns: list(input.warningSigns),
    activity: list(input.activity),
    followUpDate: date("followUpDate"),
    followUpWith: input.followUpWith === null ? null : clip(input.followUpWith, LIMITS.item),
    notes: input.notes === null ? null : clip(input.notes, LIMITS.notes),
    uncertain: [...uncertain].slice(0, 50),
  };
}

// ---------------------------------------------------------------------------
// Intake request bodies
// ---------------------------------------------------------------------------

const DAY_MS = 86_400_000;
export function withinDischargeWindow(date: string, now = Date.now()): boolean {
  const t = Date.parse(`${date}T00:00:00+05:30`);
  return Number.isFinite(t) && t >= now - 60 * DAY_MS && t <= now + 7 * DAY_MS;
}

// The patient fields every intake route shares.
const patientFields = {
  displayName: z.string().trim().min(1).max(80),
  phone: z
    .string()
    .max(20)
    .transform((v, ctx) => {
      const e164 = normalizeIndianPhone(v);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number" });
        return z.NEVER;
      }
      return e164;
    }),
  language: z.enum(LANGUAGES),
  // Up to 60 days back (late entry) and 7 days ahead (planned discharge).
  dischargeDate: z.iso.date().refine(withinDischargeWindow, "Discharge date must be within the last 60 days or next 7"),
};

export const IntakeDictationSchema = z
  .object({ ...patientFields, text: z.string().trim().min(20).max(30_000) })
  .strict();
export type IntakeDictation = z.infer<typeof IntakeDictationSchema>;

// Upload: the same patient fields as multipart text fields, plus the language
// the document is written in (an OCR hint; English by default).
export const IntakeUploadFieldsSchema = z
  .object({ ...patientFields, docLanguage: z.enum(["en-IN", "hi-IN", "ta-IN", "kn-IN"]).default("en-IN") })
  .strict();
export type IntakeUploadFields = z.infer<typeof IntakeUploadFieldsSchema>;
