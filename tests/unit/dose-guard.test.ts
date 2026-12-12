import { describe, expect, it } from "vitest";
import { doseInMg, doseWarnings, timesPerDay } from "@/lib/text/dose-guard";

const med = (name: string, dose: string | null, frequency: string | null = "1-0-1") => ({ name, dose, frequency });

describe("doseInMg / timesPerDay", () => {
  it("reads units", () => {
    expect(doseInMg("500 mg")?.mg).toBe(500);
    expect(doseInMg("1 g")?.mg).toBe(1000);
    expect(doseInMg("400 mcg")?.mg).toBe(0.4);
    expect(doseInMg("5 ml")).toBeNull();
  });
  it("counts times a day", () => {
    expect(timesPerDay("1-0-1")).toBe(2);
    expect(timesPerDay("every 6 hours")).toBe(4);
    expect(timesPerDay("3 times a day")).toBe(3);
    expect(timesPerDay(null)).toBeNull();
  });
});

describe("doseWarnings", () => {
  it("normal doses pass", () => {
    expect(doseWarnings([med("Paracetamol", "650 mg"), med("Pantoprazole", "40 mg", "1-0-0"), med("Cough syrup", "5 ml")])).toEqual([]);
  });
  it("catches a 10x slip and suggests the likely dose", () => {
    const w = doseWarnings([med("Paracetamol", "6500 mg")]);
    expect(w[0]!.message).toContain("Did the doctor say 650 mg?");
  });
  it("catches grams said for milligrams", () => {
    expect(doseWarnings([med("Amoxicillin", "500 g")]).map((w) => w.message).join(" ")).toContain("milligrams said as grams");
  });
  it("catches a daily total over the maximum", () => {
    const w = doseWarnings([med("Paracetamol", "1 g", "every 4 hours")]);
    expect(w.some((x) => x.message.includes("daily maximum"))).toBe(true);
  });
  it("flags a low adult dose but says it may be a child's", () => {
    expect(doseWarnings([med("Paracetamol", "50 mg")])[0]!.message).toContain("Fine for a child");
  });
  it("catches duplicate active ingredient across brand and generic", () => {
    const w = doseWarnings([med("Dolo 650", "650 mg"), med("Paracetamol", "500 mg")]);
    expect(w.some((x) => x.message.includes("Duplicate active ingredient (Paracetamol)"))).toBe(true);
  });
  it("catches dual NSAID stacking", () => {
    const w = doseWarnings([med("Ibuprofen", "400 mg"), med("Diclofenac", "50 mg")]);
    expect(w.some((x) => x.message.includes("Duplicate NSAID class"))).toBe(true);
  });
  it("catches penicillin allergy, renal impairment, dengue NSAID risk, and missing antibiotic duration", () => {
    const w = doseWarnings(
      [
        { name: "Amoxiclav", dose: "625 mg", frequency: "1-0-1", days: null },
        { name: "Ibuprofen", dose: "400 mg", frequency: "1-0-1", days: 5 },
      ],
      { notes: "Dengue fever. Known penicillin allergy. CKD stage 3, creatinine 2.4." },
    );
    const joined = w.map((x) => x.message).join(" | ");
    expect(joined).toContain("penicillin allergy");
    expect(joined).toContain("kidney impairment");
    expect(joined).toContain("Dengue / low-platelet");
    expect(joined).toContain("No duration (days) stated");
  });
});
