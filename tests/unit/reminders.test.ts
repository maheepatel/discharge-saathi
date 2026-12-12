import { describe, expect, it } from "vitest";
import { visitReminder } from "@/lib/agent/reminders";
import type { PlanFields } from "@/lib/ai/schemas";

const plan: PlanFields = {
  procedure: "c-section",
  dischargeDate: "2026-11-27",
  medicines: [
    { name: "Paracetamol", dose: "650 mg", frequency: "1-1-1", days: 5 },
    { name: "Cefuroxime", dose: "500 mg", frequency: "twice a day", days: 5 },
    { name: "Iron", dose: null, frequency: "at night", days: 90 },
  ],
  woundCare: [],
  warningSigns: [],
  activity: [],
  followUpDate: "2026-12-04",
  followUpWith: "Dr Anjali Rao",
  notes: null,
  uncertain: [],
};

describe("visitReminder", () => {
  it("fires the day before and on the day only", () => {
    expect(visitReminder(plan, "en-IN", "2026-12-03")).toContain("tomorrow");
    expect(visitReminder(plan, "en-IN", "2026-12-04")).toContain("today");
    expect(visitReminder(plan, "en-IN", "2026-12-02")).toBeNull();
    expect(visitReminder({ ...plan, followUpDate: null }, "en-IN", "2026-12-04")).toBeNull();
  });
});
