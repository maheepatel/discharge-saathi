import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { PlanFields } from "@/lib/ai/schemas";
import { isGreeting, looksLikeQuestion, qaSystemPrompt, safeAnswer, wantsNurse } from "@/lib/agent/qa-agent";

const plan: PlanFields = {
  procedure: "other", dischargeDate: null,
  medicines: [{ name: "Dolo 650", dose: "650 mg", frequency: "1-1-1", days: 3 }],
  woundCare: [], warningSigns: ["Bleeding gums"], activity: [], followUpDate: null, followUpWith: null, notes: "Dengue fever", uncertain: [],
};

describe("free questions", () => {
  it("spots questions in four languages, not plain answers", () => {
    for (const q of ["kya chawal kha sakte hain?", "can she take a bath", "ಊಟ ಮಾಡಬಹುದಾ", "குளிக்கலாமா", "दवा कब लेनी है"]) expect(looksLikeQuestion(q)).toBe(true);
    for (const a of ["no fever, pain 2", "bukhar nahi hai", "sab theek"]) expect(looksLikeQuestion(a)).toBe(false);
  });
  it("greetings and nurse requests", () => {
    expect(isGreeting("namaste 🙏")).toBe(true);
    expect(isGreeting("namaste, chawal kha sakte?")).toBe(false);
    expect(wantsNurse("mujhe nurse se baat karni hai")).toBe(true);
    expect(wantsNurse("I want to talk to the doctor")).toBe(true);
    expect(wantsNurse("doctor ne kaha tha")).toBe(false);
  });
  it("the prompt fences the model to this illness and plan", () => {
    const p = qaSystemPrompt({ illness: "Dengue fever", dayAtHome: 2, plan, hospital: "City Hospital" });
    expect(p).toContain("Dengue fever, day 2");
    expect(p).toContain("Dolo 650 650 mg 1-1-1 for 3 days");
    expect(p).toMatch(/Never: name or suggest a medicine/);
  });
  it("code downgrades an answer that names a new medicine or dose", () => {
    const base = { kind: "answer" as const, summary: "pain" };
    expect(safeAnswer({ ...base, answer: "Take Brufen 400 mg for pain." }, plan).kind).toBe("needs_clinician");
    expect(safeAnswer({ ...base, answer: "Take 1000 mg of it." }, plan).kind).toBe("needs_clinician");
    expect(safeAnswer({ ...base, answer: "Keep taking Dolo 650 mg three times a day after food." }, plan).kind).toBe("answer");
    expect(safeAnswer({ ...base, answer: "Yes, soft rice and dal are good. Drink plenty of fluids." }, plan).kind).toBe("answer");
  });
});
