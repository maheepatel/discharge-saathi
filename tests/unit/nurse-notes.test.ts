import { describe, expect, it } from "vitest";
import { cleanReport, fallbackReport } from "@/lib/notes/report";
import { allergyWarnings } from "@/lib/text/dose-guard";
import { conditionLabel } from "@/lib/text/condition";

describe("nurse note fallback", () => {
  it("keeps every sentence and pulls vitals without inventing", () => {
    const r = fallbackReport("BP 130/80, pulse 88. No fever. Dressing changed.");
    expect(r.vitals).toEqual([{ name: "BP", value: "130/80" }, { name: "PULSE", value: "88" }]);
    expect(r.observations).toEqual(["BP 130/80, pulse 88.", "No fever.", "Dressing changed."]);
    expect(r.medicinesGiven).toEqual([]);
  });
  it("clips and drops empty items", () => {
    const r = cleanReport({ situation: "  ", vitals: [{ name: "", value: "1" }], observations: ["  ok  ", ""], medicinesGiven: [], concerns: [], actions: [], handover: [] });
    expect(r.situation).toBe("");
    expect(r.vitals).toEqual([]);
    expect(r.observations).toEqual(["ok"]);
  });
});

describe("allergy clash", () => {
  const med = (name: string) => ({ name, dose: null, frequency: null, days: null });
  it("catches a drug family match", () => {
    expect(allergyWarnings([med("Amoxicillin"), med("Paracetamol")], ["Penicillin: rash"])).toHaveLength(1);
  });
  it("ignores 'no known drug allergies'", () => {
    expect(allergyWarnings([med("Amoxicillin")], ["No known drug allergies"])).toEqual([]);
  });
  it("catches the same name", () => {
    expect(allergyWarnings([med("Diclofenac 50")], ["Diclofenac"])[0]!.name).toBe("Diclofenac 50");
  });
});

describe("condition label", () => {
  it("uses the diagnosis the plan starts with", () => {
    expect(conditionLabel("other", { notes: "Dengue fever. Platelets low." } as never)).toBe("Dengue fever");
    expect(conditionLabel("c-section", null)).toBe("C-section");
  });
});
