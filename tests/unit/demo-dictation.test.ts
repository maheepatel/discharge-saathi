import { describe, expect, it } from "vitest";
import { extractByRules } from "@/lib/nursing/extract";
import { demoNote } from "@/lib/nursing/demo-notes";
import { TEMPLATES } from "@/lib/nursing/templates";
import { doseSlots } from "@/lib/text/patient-dose";

describe("demo nurse values", () => {
  it("dengue round fills the key readings", () => {
    const t = TEMPLATES.find((x) => x.id === "dengue")!;
    const { values } = extractByRules(demoNote("dengue"), t);
    expect(values).toMatchObject({ pulse: "92", bp: "110/70", platelets: "120000", hct: "38", urine: "900" });
  });
  it.each(["vitals", "diabetic", "cardiac", "postop", "postnatal", "wound", "discharge_note", "sbar"])("%s demo fills at least 4 fields", (id) => {
    const t = TEMPLATES.find((x) => x.id === id)!;
    const filled = Object.values(extractByRules(demoNote(id), t).values).filter(Boolean).length;
    expect(filled).toBeGreaterThanOrEqual(4);
  });
});

describe("meal-time frequencies get a reminder slot", () => {
  it("before breakfast is morning, after dinner is night", () => {
    expect(doseSlots("before breakfast")).toEqual([true, false, false]);
    expect(doseSlots("after dinner")).toEqual([false, false, true]);
    expect(doseSlots("weekly before breakfast")).toBeNull();
  });
});
