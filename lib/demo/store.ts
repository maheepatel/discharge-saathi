import "server-only";
import type { FlagRow, PatientRow, PlanRow } from "@/lib/db/types";
import { DEMO_PATIENTS, DEMO_PLANS, demoSeedCheckins, demoSeedFlags } from "@/lib/demo/fixtures";

// In-memory data for DEMO_MODE. Lives on globalThis so dev hot reloads keep
// it; resets when the server restarts. Never holds real patient data.

export type DemoCheckin = { id: string; patient_id: string; day: number; created_at: string; answers?: unknown; completed_at?: string; level?: "green" | "amber" | "red" };
export type DemoJoinCode = { patient_id: string; code_hash: string; expires_at: string; used_at: string | null };
export type DemoContact = { patient_id: string; phone_e164: string; opted_out?: boolean };
type DemoStore = { patients: PatientRow[]; plans: PlanRow[]; flags: FlagRow[]; checkins: DemoCheckin[]; joinCodes: DemoJoinCode[]; contacts: DemoContact[] };

const g = globalThis as typeof globalThis & { __dsDemoStore?: DemoStore };

export function demoStore(): DemoStore {
  g.__dsDemoStore ??= {
    patients: DEMO_PATIENTS.map((p) => ({ ...p })),
    plans: DEMO_PLANS.map((p) => ({ ...p })),
    flags: demoSeedFlags(),
    checkins: demoSeedCheckins(),
    joinCodes: [],
    contacts: [],
  };
  g.__dsDemoStore.plans ??= [];
  g.__dsDemoStore.checkins ??= [];
  g.__dsDemoStore.joinCodes ??= [];
  g.__dsDemoStore.contacts ??= [];
  return g.__dsDemoStore;
}
