import { describe, expect, it } from "vitest";
import { planMessage } from "@/lib/agent/plan-message";
import { agentText, speakable } from "@/lib/agent/messages";
import type { PlanFields } from "@/lib/ai/schemas";

const fields: PlanFields = {
  procedure: "c-section",
  dischargeDate: "2026-11-27",
  medicines: [
    { name: "Paracetamol", dose: "650 mg", frequency: "three times a day", days: 5 },
    { name: "Ferrous sulphate with folic acid", dose: null, frequency: null, days: null },
  ],
  woundCare: [],
  warningSigns: ["Fever", "Pus from stitches"],
  activity: [],
  followUpDate: "2026-12-04",
  followUpWith: "Dr Anjali Rao",
  notes: null,
  uncertain: [],
};

describe("planMessage", () => {
  it("puts medicines in an aligned monospace table", () => {
    const msg = planMessage(fields, "en-IN", "Sunrise Hospital");
    const block = msg.split("```")[1]!.trim().split("\n");
    expect(block).toHaveLength(2);
    expect(block[0]).toMatch(/^Paracetamol\s+650 mg\s+1-1-1\s+5$/);
    // long names are cut with an ellipsis so columns stay aligned
    expect(block[1]!.indexOf("-")).toBe(block[0]!.indexOf("650"));
    expect(msg).toContain("• Fever");
    expect(msg).toContain("2026-12-04 · Dr Anjali Rao");
    expect(msg).toContain("108");
  });

  it("skips empty sections", () => {
    const msg = planMessage({ ...fields, medicines: [], warningSigns: [], followUpDate: null, followUpWith: null }, "hi-IN", "H");
    expect(msg).not.toContain("```");
    expect(msg).not.toContain("•");
  });
});

describe("speakable", () => {
  it("removes WhatsApp formatting and emoji before text-to-speech", () => {
    const spoken = speakable(agentText("en-IN", "red", "Sunrise Hospital"));
    expect(spoken).not.toMatch(/[*_~`]/);
    expect(spoken).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(spoken).toContain("108");
  });
});
