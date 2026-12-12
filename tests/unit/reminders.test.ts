import { describe, expect, it } from "vitest";
import { medicineReminder, visitReminder } from "@/lib/agent/reminders";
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

describe("medicineReminder", () => {
  it("groups running medicines by time of day", () => {
    const m = medicineReminder(plan, "en-IN", 3)!;
    expect(m).toContain("day 3");
    const night = m.split("*🌙 Night*")[1]!;
    expect(night).toContain("Paracetamol");
    expect(night).toContain("Cefuroxime");
    expect(night).toContain("Iron");
    expect(m).toContain("Paracetamol — 1 tablet"); // how many, not the strength
    expect(m.split("*☀️ Afternoon*")[1]!.split("*🌙 Night*")[0]).toContain("Paracetamol");
  });
  it("drops finished courses and stops when none are left", () => {
    expect(medicineReminder(plan, "hi-IN", 10)).not.toContain("Paracetamol");
    expect(medicineReminder({ ...plan, medicines: plan.medicines.slice(0, 2) }, "en-IN", 10)).toBeNull();
    expect(medicineReminder(plan, "en-IN", 0)).toBeNull();
  });
});

describe("visitReminder", () => {
  it("fires the day before and on the day only", () => {
    expect(visitReminder(plan, "en-IN", "2026-12-03")).toContain("tomorrow");
    expect(visitReminder(plan, "en-IN", "2026-12-04")).toContain("today");
    expect(visitReminder(plan, "en-IN", "2026-12-02")).toBeNull();
    expect(visitReminder({ ...plan, followUpDate: null }, "en-IN", "2026-12-04")).toBeNull();
  });
});
