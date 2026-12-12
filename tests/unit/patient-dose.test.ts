import { describe, expect, it } from "vitest";
import { familyAmount, familySpokenEnglish, familyWhen } from "@/lib/text/patient-dose";

const m = (dose: string | null, frequency: string | null = null, name = "Paracetamol", days: number | null = null) => ({ name, dose, frequency, days });

describe("familyAmount: how many, not the strength", () => {
  it.each([
    [m("500 mg"), "1 tablet"],
    [m("650mg"), "1 tablet"],
    [m(null), "1 tablet"],
    [m("2 tablets of 500 mg"), "2 tablets"],
    [m("500 mg", "two tabs twice a day"), "2 tablets"],
    [m("half tab"), "½ tablet"],
    [m("5 ml", "three times a day", "Cough syrup"), "5 ml"],
    [m("2 drops", "four times a day", "Eye drops"), "2 drops"],
    [m("10 units", "before breakfast", "Insulin glargine"), "10 units"],
  ])("%j → %s", (med, expected) => {
    expect(familyAmount(med, "en-IN")).toBe(expected);
  });
  it("speaks the family's language", () => {
    expect(familyAmount(m("500 mg"), "hi-IN")).toBe("1 गोली");
    expect(familyAmount(m("500 mg"), "ta-IN")).toBe("1 மாத்திரை");
    expect(familyAmount(m("500 mg"), "kn-IN")).toBe("1 ಮಾತ್ರೆ");
  });
});

describe("familyWhen", () => {
  it("turns 1-0-1 into morning and night with food and days", () => {
    expect(familyWhen(m("500 mg", "1-0-1 after food", "Paracetamol", 5), "en-IN")).toBe("🌅 Morning · 🌙 Night · After food · 5 days");
    expect(familyWhen(m("500 mg", "twice a day", "Paracetamol", 3), "hi-IN", false)).toBe("सुबह · रात · 3 दिन");
  });
  it("says 'only when needed' for SOS", () => {
    expect(familyWhen(m("500 mg", "SOS for pain"), "en-IN")).toBe("Only when needed");
  });
});

describe("familySpokenEnglish", () => {
  it("is one plain sentence for the voice note", () => {
    expect(familySpokenEnglish(m("500 mg", "1-0-1", "Paracetamol", 5))).toBe("Paracetamol, 1 tablet, morning and night, for 5 days");
  });
});
