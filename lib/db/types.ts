import { z } from "zod";
import { LANGUAGES } from "@/lib/config/constants";

// Row shapes read from Supabase or the demo store. Parsed with Zod on read,
// because the database client is untyped and a row is outside input too.

export const STAFF_ROLES = ["doctor", "nurse", "admin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const PATIENT_STATUSES = ["draft", "approved", "onboarded", "needs_explaining", "closed"] as const;
export type PatientStatus = (typeof PATIENT_STATUSES)[number];

export const PatientRowSchema = z.object({
  id: z.uuid(),
  hospital_id: z.uuid(),
  display_name: z.string().min(1),
  phone_e164: z.string().regex(/^\+[1-9][0-9]{7,14}$/),
  language: z.enum(LANGUAGES),
  procedure: z.string().min(1),
  discharge_date: z.iso.date(),
  status: z.enum(PATIENT_STATUSES),
});
export type PatientRow = z.infer<typeof PatientRowSchema>;

export const FlagRowSchema = z.object({
  id: z.uuid(),
  patient_id: z.uuid(),
  level: z.enum(["amber", "red"]),
  rule_ids: z.array(z.string()),
  created_at: z.string(),
  called_at: z.string().nullable(),
  escalated_at: z.string().nullable(),
  called_by: z.string().nullable().optional(),
  call_stage: z.number().int().optional(),
  acknowledged_at: z.string().nullable().optional(),
  acknowledged_via: z.string().nullable().optional(),
  evidence: z
    .object({ transcriptExcerpt: z.string().max(200).optional(), reasons: z.array(z.string()).optional(), photoPath: z.string().optional() })
    .catch({})
    .optional(),
});
export type FlagRow = z.infer<typeof FlagRowSchema>;
export type FlagView = FlagRow & { patientName: string };

export const PLAN_SOURCES = ["upload", "excel", "dictation"] as const;

export type PlanRow = {
  id: string;
  patient_id: string;
  source: (typeof PLAN_SOURCES)[number];
  raw_text: string | null;
  fields: unknown; // parse with PlanFieldsSchema before use
  rulebook_version: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
};

export type StaffContext = {
  // "demo" sessions only ever touch the in-memory demo store.
  mode: "demo" | "supabase";
  userId: string;
  hospitalId: string;
  role: StaffRole;
  displayName: string;
};
