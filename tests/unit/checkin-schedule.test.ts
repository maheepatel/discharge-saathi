import { describe, expect, it } from "vitest";
import { canTriggerCheckin, daysSinceDischarge, dueCheckinDay } from "@/lib/checkins/schedule";

const at = (iso: string) => Date.parse(`${iso}T10:00:00+05:30`);

describe("daysSinceDischarge (IST calendar days)", () => {
  it("counts calendar days in India", () => {
    expect(daysSinceDischarge("2026-11-30", at("2026-11-30"))).toBe(0);
    expect(daysSinceDischarge("2026-11-27", at("2026-11-30"))).toBe(3);
  });
  it("counts the IST day, not the UTC day", () => {
    // 00:30 IST on 1 Dec is still 30 Nov in UTC.
    expect(daysSinceDischarge("2026-11-30", Date.parse("2026-12-01T00:30:00+05:30"))).toBe(1);
  });
});

describe("dueCheckinDay", () => {
  it.each([
    ["2026-11-30", "2026-11-30", [], null], // day 0: nothing yet
    ["2026-11-28", "2026-11-30", [], null], // day 2: first check-in is day 3
    ["2026-11-27", "2026-11-30", [], 3],
    ["2026-11-24", "2026-11-30", [], 6], // the latest due day, not an old one
    ["2026-11-27", "2026-11-30", [3], null], // already sent
    ["2026-11-25", "2026-11-30", [3], null], // day 5: day 3 sent, day 6 not due
    ["2026-11-21", "2026-11-30", [3, 6], 9],
    ["2026-11-10", "2026-11-30", [3, 6, 9, 12, 15], null], // all done
  ] as const)("discharged %s, today %s, sent %j → %s", (discharge, today, sent, expected) => {
    expect(dueCheckinDay(discharge, at(today), [...sent])).toBe(expected);
  });
});

describe("canTriggerCheckin", () => {
  it("needs an approved or at-home patient", () => {
    expect(canTriggerCheckin("draft", 3, [])).toEqual({ ok: false, reason: "Approve the plan first." });
    expect(canTriggerCheckin("closed", 3, [])).toEqual({ ok: false, reason: "This patient's follow-up is closed." });
    expect(canTriggerCheckin("approved", 3, [])).toEqual({ ok: true });
    expect(canTriggerCheckin("onboarded", 6, [])).toEqual({ ok: true });
  });
  it("never sends the same day twice", () => {
    expect(canTriggerCheckin("onboarded", 3, [3])).toEqual({ ok: false, reason: "The day 3 check-in was already sent." });
  });
});
