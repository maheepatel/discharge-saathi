import { describe, expect, it } from "vitest";
import type { PlanFields } from "@/lib/ai/schemas";
import { formularyWarnings, planSafetyWarnings, saltsOf } from "@/lib/text/formulary";

type M = PlanFields["medicines"][number];
const med = (name: string, dose: string | null = "1 tab", frequency: string | null = "1-0-1", days: number | null = 5): M => ({ name, dose, frequency, days });
const plan = (medicines: M[], extra: Partial<PlanFields> = {}): PlanFields => ({
  procedure: "other", dischargeDate: null, medicines, woundCare: [], warningSigns: [], activity: [], followUpDate: null, followUpWith: null, notes: null, uncertain: [], ...extra,
});

describe("Indian formulary checks", () => {
  it("knows combination brands", () => {
    expect(saltsOf("Zerodol-P")).toEqual(["aceclofenac", "paracetamol"]);
    expect(saltsOf("Combiflam")).toEqual(["ibuprofen", "paracetamol"]);
    expect(saltsOf("Moxikind-CV 625")).toEqual(["amoxicillin", "clavulanate"]);
    expect(saltsOf("Tab Dolo 650")).toEqual(["paracetamol"]);
  });
  it("Dolo 650 + Combiflam = paracetamol twice", () => {
    const w = formularyWarnings([med("Dolo 650"), med("Combiflam")], "");
    expect(w.some((x) => /paracetamol/.test(x.message) && x.name === "Combiflam")).toBe(true);
  });
  it("Zerodol-P + Voveran = two NSAIDs", () => {
    const w = formularyWarnings([med("Zerodol-P"), med("Voveran 50")], "");
    expect(w.some((x) => /NSAID/.test(x.message))).toBe(true);
  });
  it("ibuprofen on a dengue discharge is flagged", () => {
    const w = formularyWarnings([med("Brufen 400")], "Dengue fever, platelets 45000");
    expect(w[0]?.message).toMatch(/dengue/);
  });
  it("antibiotic with no days is flagged, SOS is not", () => {
    expect(formularyWarnings([med("Cefuroxime 500", "500 mg", "1-0-1", null)], "")[0]?.message).toMatch(/no number of days/);
    expect(formularyWarnings([med("Paracetamol", "650 mg", "SOS", null)], "")).toEqual([]);
  });
  it("thyroxine in mg is a 1000x slip", () => {
    expect(formularyWarnings([med("Thyronorm", "50 mg", "1-0-0", 30)], "")[0]?.message).toMatch(/mcg/);
    expect(formularyWarnings([med("Thyronorm", "50 mcg", "1-0-0", 30)], "")).toEqual([]);
  });
  it("penicillin allergy catches Moxikind-CV through its salts", () => {
    const w = planSafetyWarnings(plan([med("Moxikind-CV 625")], { allergies: ["Penicillin: rash"] }));
    expect(w.some((x) => /allergy/i.test(x.message) && x.name === "Moxikind-CV 625")).toBe(true);
  });
  it("a clean plan has no warnings", () => {
    expect(planSafetyWarnings(plan([med("Dolo 650", "650 mg", "1-1-1", 3), med("Pan 40", "40 mg", "1-0-0", 5)]))).toEqual([]);
  });
});
