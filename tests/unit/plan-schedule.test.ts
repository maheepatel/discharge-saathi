import { describe, expect, it } from "vitest";
import type { PlanFields } from "@/lib/ai/schemas";
import { checkinDaysFor, courseDays, scheduleFor } from "@/lib/checkins/plan-schedule";

const plan = (meds: { name: string; frequency: string | null; days: number | null }[], notes: string | null = null): PlanFields => ({
  procedure: "other",
  dischargeDate: null,
  medicines: meds.map((m) => ({ ...m, dose: "500 mg" })),
  woundCare: [],
  warningSigns: [],
  activity: [],
  followUpDate: null,
  followUpWith: null,
  notes,
  uncertain: [],
});

describe("check-in days follow the plan", () => {
  it("wounds get days 3, 6, 9, 12, 15 whatever the course", () => {
    expect(checkinDaysFor("surgery", plan([{ name: "Cefixime", frequency: "twice a day", days: 5 }]))).toEqual([3, 6, 9, 12, 15]);
    expect(scheduleFor("c-section", null)).toEqual([3, 6, 9, 12, 15]);
  });
  it("a 3-day viral fever course is asked the day after it ends, and 3 days later", () => {
    const p = plan([{ name: "Paracetamol", frequency: "1-0-1", days: 3 }], "Viral fever");
    expect(scheduleFor("other", p)).toEqual([4, 7]);
  });
  it("uses the longest course and ignores 'only when needed' medicines", () => {
    const p = plan([
      { name: "Azithromycin", frequency: "once a day", days: 5 },
      { name: "Paracetamol", frequency: "SOS", days: 10 },
    ], "Cough and cold");
    expect(courseDays(p)).toBe(5);
    expect(scheduleFor("other", p)).toEqual([6, 9]);
  });
  it("no course length: assume 3 days", () => {
    expect(scheduleFor("other", plan([{ name: "ORS", frequency: null, days: null }]))).toEqual([4, 7]);
  });
});
