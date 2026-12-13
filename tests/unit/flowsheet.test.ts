import { describe, expect, it } from "vitest";
import { buildFlowsheet } from "@/lib/nursing/flowsheet";

const r = (id: string, at: string, fields: Record<string, string>, extra: Partial<{ templateId: string }> = {}) => ({
  id, templateId: extra.templateId ?? "vitals", author: "Sister Priya", fields, scores: [{ label: id === "c" ? "NEWS2 (3 of 7 readings)" : "NEWS2", value: id === "b" ? "7" : "1", tone: (id === "b" ? "red" : "green") as "red" | "green" }], warnings: [], createdAt: at,
});

describe("nursing flowsheet (parameters down, dates across)", () => {
  const fs = buildFlowsheet([
    r("b", "2026-12-11T09:00:00Z", { temp: "102", pulse: "118", bp: "96/80", remarks: "a very long free text note that does not belong in a chart cell" }),
    r("a", "2026-12-11T02:30:00Z", { temp: "98.6", pulse: "84", bp: "120/80" }),
    r("c", "2026-12-12T03:00:00Z", { temp: "37", spo2: "91", platelets: "38000", hct: "47" }),
  ]);

  it("orders visits by time and groups them under IST dates", () => {
    expect(fs.columns.map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(fs.columns[0]!.time).toBe("08:00");
    expect(fs.dates.map((d) => d.span)).toEqual([2, 1]);
  });

  it("puts vitals first in TPR order and flags out-of-range values", () => {
    const vit = fs.groups[0]!;
    expect(vit.title).toBe("Vital signs");
    expect(vit.rows.map((x) => x.key)).toEqual(["temp", "pulse", "bp", "spo2"]);
    expect(vit.rows[0]!.cells.map((c) => c?.flag ?? null)).toEqual([null, "high", null]);
    expect(vit.rows[3]!.cells[2]).toEqual({ value: "91", flag: "low" });
    const blood = fs.groups.find((g) => g.title === "Blood tests")!;
    expect(blood.rows[0]!.cells[2]!.flag).toBe("low");
    expect(blood.rows[1]).toMatchObject({ key: "hct", label: "Haematocrit (PCV)" });
    expect(blood.rows[1]!.cells[2]!.flag).toBe("high");
  });

  it("keeps scores as rows and leaves long notes out of the grid", () => {
    expect(fs.groups.find((g) => g.title.startsWith("Scores"))!.rows[0]!.cells.map((c) => c?.value)).toEqual(["1", "7", "1"]);
    expect(fs.groups.flatMap((g) => g.rows).some((x) => x.key === "remarks")).toBe(false);
  });
});

describe("discharge summary: diet and the dictation checklist", () => {
  it("keeps diet out of activity and reads diet, allergies, conditions offline", async () => {
    const { sanitizePlanFields, emptyPlanFields } = await import("@/lib/ai/schemas");
    const f = sanitizePlanFields({ ...emptyPlanFields(), activity: ["Vegetarian", "Walk daily"], diet: ["Vegetarian"] });
    expect(f.activity).toEqual(["Walk daily"]);
    const { allergiesIn, conditionsIn, dietIn, checklistStatus } = await import("@/lib/intake/summary-checklist");
    const text = "Known diabetic and hypertensive. Allergic to penicillin. Jain food, low salt, diabetic diet.";
    expect(conditionsIn(text)).toEqual(["Diabetes", "Hypertension"]);
    expect(allergiesIn(text)).toEqual(["Penicillin"]);
    expect(dietIn(text)).toEqual(["Jain food", "Diabetic diet: no sugar or sweets", "Low salt"]);
    expect(allergiesIn("NKDA")).toEqual(["No known drug allergies"]);
    expect(checklistStatus("Paracetamol 500 mg TDS").filter((c) => c.done).map((c) => c.key)).toEqual(["medicines"]);
  });
});
