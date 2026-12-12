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
  it("lists each medicine as how many + when, never the strength", () => {
    const msg = planMessage(fields, "en-IN", "Sunrise Hospital");
    expect(msg).toContain("*1. Paracetamol* — 1 tablet");
    expect(msg).toContain("🌅 ✅   ☀️ ✅   🌙 ✅");
    expect(msg).toContain("📆 5 days");
    expect(msg).toContain("_🌅 Morning · ☀️ Afternoon · 🌙 Night_");
    expect(msg).toContain("*2. Ferrous sulphate with folic acid* — 1 tablet");
    expect(msg).not.toContain("650 mg");
    expect(msg).toContain("🔴 Fever");
    expect(msg).toContain("04-12-2026 · Dr Anjali Rao");
    expect(msg).toContain("108");
  });

  it("skips empty sections", () => {
    const msg = planMessage({ ...fields, medicines: [], warningSigns: [], followUpDate: null, followUpWith: null }, "hi-IN", "H");
    expect(msg).not.toContain("💊");
    expect(msg).not.toContain("🔴");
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
