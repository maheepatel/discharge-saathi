import "server-only";
import type { FlagRow, PatientRow, PlanRow } from "@/lib/db/types";
import { DEMO_PATIENTS } from "@/lib/demo/fixtures";

// In-memory data for DEMO_MODE. Lives on globalThis so dev hot reloads keep
// it; resets when the server restarts. Never holds real patient data.

type DemoStore = { patients: PatientRow[]; plans: PlanRow[]; flags: FlagRow[] };

const g = globalThis as typeof globalThis & { __dsDemoStore?: DemoStore };

export function demoStore(): DemoStore {
  g.__dsDemoStore ??= {
    patients: DEMO_PATIENTS.map((p) => ({ ...p })),
    plans: [],
    flags: [],
  };
  g.__dsDemoStore.plans ??= [];
  return g.__dsDemoStore;
}
