import type { PlanFields } from "@/lib/ai/schemas";
import type { PatientRow, PlanRow } from "@/lib/db/types";

// Made-up hospital, staff and patients for DEMO_MODE. No real person.
// Phone numbers use the +91 90000 000xx block and are not reachable.
// Keep in sync with supabase/seed.sql.

export const DEMO_HOSPITAL = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Saathi Demo Women's Hospital",
  // Unreachable demo number in the +91 90000 000xx block.
  whatsappE164: "+919000000099",
} as const;

export const DEMO_STAFF = {
  userId: "00000000-0000-4000-8000-000000000101",
  hospitalId: DEMO_HOSPITAL.id,
  role: "nurse",
  displayName: "Sister Demo (Ward 4)",
} as const;

export const DEMO_PATIENTS: readonly PatientRow[] = [
  {
    id: "00000000-0000-4000-8000-000000001001",
    hospital_id: DEMO_HOSPITAL.id,
    display_name: "Asha K. (demo)",
    phone_e164: "+919000000001",
    language: "hi-IN",
    procedure: "c-section",
    discharge_date: "2026-11-29",
    status: "onboarded",
  },
  {
    id: "00000000-0000-4000-8000-000000001002",
    hospital_id: DEMO_HOSPITAL.id,
    display_name: "Meena R. (demo)",
    phone_e164: "+919000000002",
    language: "ta-IN",
    procedure: "c-section",
    discharge_date: "2026-11-27",
    status: "onboarded",
  },
  {
    id: "00000000-0000-4000-8000-000000001003",
    hospital_id: DEMO_HOSPITAL.id,
    display_name: "Sunita P. (demo)",
    phone_e164: "+919000000003",
    language: "hi-IN",
    procedure: "c-section",
    discharge_date: "2026-11-30",
    status: "approved",
  },
  {
    id: "00000000-0000-4000-8000-000000001004",
    hospital_id: DEMO_HOSPITAL.id,
    display_name: "Kavya S. (demo)",
    phone_e164: "+919000000004",
    language: "ta-IN",
    procedure: "c-section",
    discharge_date: "2026-11-23",
    status: "onboarded",
  },
];

// Approved plans for the seeded patients, so every demo patient opens with a
// realistic post-C-section plan. Made up; not medical advice.
const CSECTION_PLAN: PlanFields = {
  procedure: "c-section",
  dischargeDate: null,
  medicines: [
    { name: "Paracetamol", dose: "500 mg", frequency: "three times a day", days: 5 },
    { name: "Cefuroxime", dose: "500 mg", frequency: "twice a day", days: 5 },
    { name: "Pantoprazole", dose: "40 mg", frequency: "once a day before breakfast", days: 5 },
    { name: "Iron + Folic acid", dose: "100 mg", frequency: "once a day", days: 90 },
    { name: "Calcium", dose: "500 mg", frequency: "twice a day", days: 90 },
  ],
  woundCare: ["Keep the wound clean and dry", "Dressing change on day 3", "Stitches removed on day 7"],
  warningSigns: ["Fever above 100.4°F", "Pus or foul-smelling discharge from the wound", "Heavy bleeding", "Pain not settling with medicines"],
  activity: ["No lifting heavy weights for 6 weeks", "Walk a little every day", "Plenty of fluids and protein"],
  followUpDate: null,
  followUpWith: "Gynae OPD",
  notes: null,
  uncertain: [],
};

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export const DEMO_PLANS: readonly PlanRow[] = DEMO_PATIENTS.map((p, i) => ({
  id: `00000000-0000-4000-8000-00000000200${i + 1}`,
  patient_id: p.id,
  source: "dictation",
  raw_text:
    "LSCS under spinal. Uneventful recovery. Tab Paracetamol 500 mg TDS x 5 days. Tab Cefuroxime 500 mg BD x 5 days. " +
    "Tab Pantoprazole 40 mg OD before breakfast x 5 days. Iron + Folic acid OD x 90 days. Calcium 500 mg BD x 90 days. " +
    "Dressing day 3, stitches out day 7. Return if fever, wound discharge, heavy bleeding or uncontrolled pain. Review Gynae OPD in 7 days.",
  fields: { ...CSECTION_PLAN, dischargeDate: p.discharge_date, followUpDate: addDays(p.discharge_date, 7) },
  rulebook_version: "0.1.0-demo",
  approved_by: DEMO_STAFF.userId,
  approved_at: `${p.discharge_date}T11:00:00+05:30`,
  created_at: `${p.discharge_date}T10:30:00+05:30`,
}));
