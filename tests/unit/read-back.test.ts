import { describe, expect, it } from "vitest";
import type { PlanFields } from "@/lib/ai/schemas";
import { readBackCommand, readBackLines } from "@/lib/text/read-back";

const f = {
  procedure: "other", dischargeDate: null, notes: "Dengue fever without warning signs", uncertain: [],
  medicines: [{ name: "Dolo 650", dose: "650", frequency: "three times a day", days: 5 }, { name: "ORS", dose: null, frequency: "three times a day", days: null }],
  woundCare: [], warningSigns: ["bleeding gums", "black stools", "vomiting", "stomach pain"], activity: [], allergies: ["sulfa drugs"],
  followUpDate: "2026-12-16", followUpWith: "Dr. Arvind Rao",
} as unknown as PlanFields;

describe("read-back", () => {
  it("reads every medicine, the allergy and the follow-up", () => {
    const l = readBackLines("Lakshmi Devi", f).join(" ");
    expect(l).toContain("1. Dolo 650, 650, three times a day, for 5 days.");
    expect(l).toContain("2. ORS, three times a day, number of days not given.");
    expect(l).toContain("Allergies: sulfa drugs.");
    expect(l).toMatch(/Follow-up on 16 December with Dr. Arvind Rao/);
  });
  it("hot words", () => {
    expect(readBackCommand("Verified")).toBe("verify");
    expect(readBackCommand("haan sahi hai")).toBe("verify");
    expect(readBackCommand("no, the dose is wrong")).toBe("edit");
    expect(readBackCommand("repeat please")).toBe("repeat");
    expect(readBackCommand("hello")).toBeNull();
  });
});
