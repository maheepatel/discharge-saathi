import { describe, expect, it } from "vitest";
import { extractByRules } from "@/lib/nursing/extract";
import { TEMPLATES } from "@/lib/nursing/templates";

// The nurse round in docs/DEMO_DICTATION.md must fill the dengue form by rules alone.
const round = `Dengue monitoring, ten a.m.
Temperature 99.2, pulse 92, respiratory rate 18, BP 110/70, SpO2 98 percent on room air, alert, pain score 2.
Platelet count 120000, haematocrit 38.
Oral intake 1200 ml, IV fluids 500 ml, urine output 900 ml.
No warning signs, no bleeding, no abdominal pain, no vomiting.
Duty doctor informed, Dr. Rao. Plan: continue oral fluids, repeat platelets tomorrow morning.`;

describe("demo nurse dictation", () => {
  it("fills the dengue form", () => {
    const t = TEMPLATES.find((x) => x.id === "dengue")!;
    const { values } = extractByRules(round, t);
    expect(values.pulse).toBe("92");
    expect(values.bp).toBe("110/70");
    expect(values.platelets).toBe("120000");
    expect(values.urine).toBe("900");
  });
});
