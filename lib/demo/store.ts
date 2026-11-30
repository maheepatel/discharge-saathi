import "server-only";
import type { FlagRow, PatientRow, PlanRow } from "@/lib/db/types";
import { DEMO_PATIENTS, DEMO_PLANS } from "@/lib/demo/fixtures";

// In-memory data for DEMO_MODE. Lives on globalThis so dev hot reloads keep
// it; resets when the server restarts. Never holds real patient data.

export type DemoCheckin = { id: string; patient_id: string; day: number; created_at: string };
type DemoStore = { patients: PatientRow[]; plans: PlanRow[]; flags: FlagRow[]; checkins: DemoCheckin[] };

const g = globalThis as typeof globalThis & { __dsDemoStore?: DemoStore };

export function demoStore(): DemoStore {
  g.__dsDemoStore ??= {
    patients: DEMO_PATIENTS.map((p) => ({ ...p })),
    plans: DEMO_PLANS.map((p) => ({ ...p })),
    flags: [],
    checkins: [],
  };
  g.__dsDemoStore.plans ??= [];
  g.__dsDemoStore.checkins ??= [];
  return g.__dsDemoStore;
}
