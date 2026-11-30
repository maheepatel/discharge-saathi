import type { PatientRow } from "@/lib/db/types";

// Made-up hospital, staff and patients for DEMO_MODE. No real person.
// Phone numbers use the +91 90000 000xx block and are not reachable.
// Keep in sync with supabase/seed.sql.

export const DEMO_HOSPITAL = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Saathi Demo Women's Hospital",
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
