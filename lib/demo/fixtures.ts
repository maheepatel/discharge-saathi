import type { PlanFields } from "@/lib/ai/schemas";
import type { FlagRow, PatientRow, PlanRow } from "@/lib/db/types";

// Made-up hospital, staff and patients for DEMO_MODE. No real person.
// Phone numbers use the +91 90000 000xx block and are not reachable.
// Keep in sync with supabase/seed.sql.

export const DEMO_HOSPITAL = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Saathi Demo Hospital",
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
    procedure: "other", // dengue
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
    display_name: "Ravi S. (demo)",
    phone_e164: "+919000000004",
    language: "kn-IN",
    procedure: "other", // appendix surgery
    discharge_date: "2026-11-23",
    status: "onboarded",
  },
];

// Approved plans for the seeded patients: two C-sections, a dengue fever and
// an appendix surgery, so the demo shows care for every kind of discharge.
// Made up; not medical advice.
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

const CSECTION_TEXT =
  "LSCS under spinal. Uneventful recovery. Tab Paracetamol 500 mg TDS x 5 days. Tab Cefuroxime 500 mg BD x 5 days. " +
  "Tab Pantoprazole 40 mg OD before breakfast x 5 days. Iron + Folic acid OD x 90 days. Calcium 500 mg BD x 90 days. " +
  "Dressing day 3, stitches out day 7. Return if fever, wound discharge, heavy bleeding or uncontrolled pain. Review Gynae OPD in 7 days.";

const DENGUE_PLAN: PlanFields = {
  procedure: "other",
  dischargeDate: null,
  medicines: [
    { name: "Paracetamol", dose: "650 mg", frequency: "one-zero-one after food", days: 5 },
    { name: "ORS", dose: "1 sachet in 1 litre water", frequency: "sip through the day", days: 7 },
  ],
  woundCare: [],
  warningSigns: ["Bleeding from gums or nose", "Repeated vomiting", "Severe stomach pain", "Drowsiness or restlessness"],
  activity: ["Drink 3 litres of fluids a day", "No ibuprofen or aspirin", "Rest at home for a week"],
  followUpDate: null,
  followUpWith: "Medicine OPD, repeat CBC",
  notes: "Dengue fever, platelets recovered to 1.2 lakh.",
  uncertain: [],
};
const DENGUE_TEXT =
  "Dengue fever, platelets recovered to 1.2 lakh. Paracetamol 650 one-zero-one x 5 days. ORS through the day x 7 days. " +
  "3 litres fluids, no ibuprofen or aspirin. Return if gum bleeding, vomiting, stomach pain or drowsiness. Review with CBC in 7 days.";

const SURGERY_PLAN: PlanFields = {
  procedure: "other",
  dischargeDate: null,
  medicines: [
    { name: "Amoxiclav", dose: "625 mg", frequency: "twice a day", days: 5 },
    { name: "Paracetamol", dose: "500 mg", frequency: "as needed for pain", days: null },
  ],
  woundCare: ["Keep the port sites dry", "Dressing change on day 3"],
  warningSigns: ["Fever", "Pus or fluid from the wound", "Severe stomach pain", "Vomiting"],
  activity: ["No heavy lifting for 4 weeks", "Soft diet for 3 days"],
  followUpDate: null,
  followUpWith: "Surgery OPD",
  notes: "Laparoscopic appendectomy.",
  uncertain: [],
};
const SURGERY_TEXT =
  "Laparoscopic appendectomy, uneventful. Amoxiclav 625 BD x 5 days, Paracetamol 500 SOS. Port sites dry, dressing day 3. " +
  "Return if fever, wound discharge, severe pain or vomiting. Surgery OPD in 7 days for suture removal.";

const PLAN_FOR: Record<string, { fields: PlanFields; text: string; version: string }> = {
  "00000000-0000-4000-8000-000000001002": { fields: DENGUE_PLAN, text: DENGUE_TEXT, version: "0.1.0-draft" },
  "00000000-0000-4000-8000-000000001004": { fields: SURGERY_PLAN, text: SURGERY_TEXT, version: "0.1.0-draft" },
};

export const DEMO_PLANS: readonly PlanRow[] = DEMO_PATIENTS.map((p, i) => {
  const plan = PLAN_FOR[p.id] ?? { fields: CSECTION_PLAN, text: CSECTION_TEXT, version: "0.1.0-demo" };
  return {
    id: `00000000-0000-4000-8000-00000000200${i + 1}`,
    patient_id: p.id,
    source: "dictation",
    raw_text: plan.text,
    fields: { ...plan.fields, dischargeDate: p.discharge_date, followUpDate: addDays(p.discharge_date, 7) },
    rulebook_version: plan.version,
    approved_by: DEMO_STAFF.userId,
    approved_at: `${p.discharge_date}T11:00:00+05:30`,
    created_at: `${p.discharge_date}T10:30:00+05:30`,
  };
});

/** Open flags on first load, so the demo dashboard shows the triage queue at once. */
export function demoSeedFlags(now = Date.now()): FlagRow[] {
  const ago = (min: number) => new Date(now - min * 60_000).toISOString();
  return [
    {
      id: "00000000-0000-4000-8000-000000003001",
      patient_id: "00000000-0000-4000-8000-000000001002",
      level: "red",
      rule_ids: ["R1"],
      created_at: ago(12),
      called_at: null,
      escalated_at: null,
      evidence: { transcriptExcerpt: "Kal se bukhar hai aur masoodon se khoon aa raha hai", reasons: ["Bleeding from gums or nose (dengue warning sign)"] },
    },
    {
      id: "00000000-0000-4000-8000-000000003002",
      patient_id: "00000000-0000-4000-8000-000000001001",
      level: "amber",
      rule_ids: ["A2"],
      created_at: ago(95),
      called_at: null,
      escalated_at: null,
      evidence: { transcriptExcerpt: "Tanke ke paas thoda laal hai aur thoda paani nikal raha hai. Bukhaar nahi. Dard teen.", reasons: ["Fluid and redness at the wound"] },
    },
  ];
}

/**
 * Demo-only check-in history so the patient page's recovery wave has points.
 * Days follow each demo patient's discharge date; levels match the seeded
 * flags (Meena's red gum bleed, Asha's amber wound). Demo mode only.
 */
export function demoSeedCheckins(): Array<{ id: string; patient_id: string; day: number; created_at: string; completed_at: string; answers: unknown; level: "green" | "amber" | "red" }> {
  const rows: Array<[string, string, number, "green" | "amber" | "red", Record<string, unknown>]> = [
    ["00000000-0000-4000-8000-000000001001", "2026-11-29", 3, "green", { fever: false, pain: 4, woundDischarge: false }],
    ["00000000-0000-4000-8000-000000001001", "2026-11-29", 6, "green", { fever: false, pain: 3, woundDischarge: false }],
    ["00000000-0000-4000-8000-000000001001", "2026-11-29", 9, "green", { fever: false, pain: 2, woundDischarge: false }],
    ["00000000-0000-4000-8000-000000001001", "2026-11-29", 12, "amber", { fever: false, pain: 3, woundDischarge: true, woundRedness: true }],
    ["00000000-0000-4000-8000-000000001002", "2026-11-27", 8, "amber", { fever: true, pain: 4, vomiting: true }],
    ["00000000-0000-4000-8000-000000001002", "2026-11-27", 11, "red", { fever: true, gumBleeding: true }],
    ["00000000-0000-4000-8000-000000001004", "2026-11-23", 3, "amber", { fever: false, pain: 6 }],
    ["00000000-0000-4000-8000-000000001004", "2026-11-23", 6, "green", { fever: false, pain: 4 }],
    ["00000000-0000-4000-8000-000000001004", "2026-11-23", 9, "green", { fever: false, pain: 3 }],
    ["00000000-0000-4000-8000-000000001004", "2026-11-23", 12, "green", { fever: false, pain: 2 }],
    ["00000000-0000-4000-8000-000000001004", "2026-11-23", 15, "green", { fever: false, pain: 1 }],
  ];
  return rows.map(([patient_id, discharge, day, level, answers], i) => {
    const at = new Date(`${discharge}T04:30:00Z`);
    at.setUTCDate(at.getUTCDate() + day);
    const iso = at.toISOString();
    return { id: `00000000-0000-4000-8000-${String(5000 + i).padStart(12, "0")}`, patient_id, day, created_at: iso, completed_at: new Date(at.getTime() + 40 * 60_000).toISOString(), answers, level };
  });
}
