import { describe, expect, it } from "vitest";
import {
  IntakeDictationSchema,
  sanitizePlanFields,
  emptyPlanFields,
  withinDischargeWindow,
  type PlanFields,
} from "@/lib/ai/schemas";
import { stripAadhaar, normalizeIndianPhone } from "@/lib/intake/sanitize";
import { createQuota } from "@/lib/ai/quota";
import { demoExtractPlan } from "@/lib/ai/demo-extract";

const base: PlanFields = {
  ...emptyPlanFields(),
  procedure: "c-section",
  medicines: [{ name: "Paracetamol", dose: "500 mg", frequency: "three times a day", days: 5 }],
};

describe("sanitizePlanFields (second check on model output)", () => {
  it("keeps a well-formed plan", () => {
    expect(sanitizePlanFields(base).medicines).toHaveLength(1);
  });

  it("drops dates that aren't real YYYY-MM-DD dates", () => {
    const out = sanitizePlanFields({ ...base, dischargeDate: "next tuesday", followUpDate: "2026-02-30" });
    expect(out.dischargeDate).toBeNull();
    expect(out.followUpDate).toBeNull();
    expect(out.uncertain).toEqual(expect.arrayContaining(["dischargeDate", "followUpDate"]));
  });

  it("removes Aadhaar-like numbers the model copied from the document", () => {
    const out = sanitizePlanFields({ ...base, notes: "Aadhaar 2345 6789 0123 verified" });
    expect(out.notes).not.toMatch(/2345\s?6789\s?0123/);
  });

  it("caps list lengths and string lengths", () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Med ${i}`, dose: null, frequency: null, days: null }));
    const out = sanitizePlanFields({ ...base, medicines: many, notes: "x".repeat(5000) });
    expect(out.medicines.length).toBeLessThanOrEqual(20);
    expect(out.notes!.length).toBeLessThanOrEqual(1000);
  });

  it("strips dosage-form prefixes from medicine names", () => {
    const meds = ["Tab Paracetamol", "Cap. Amoxicillin", "Inj Iron", "Tablet Calcium"].map((name) => ({ name, dose: null, frequency: null, days: null }));
    expect(sanitizePlanFields({ ...base, medicines: meds }).medicines.map((m) => m.name)).toEqual(["Paracetamol", "Amoxicillin", "Iron", "Calcium"]);
  });

  it("rejects impossible medicine durations", () => {
    const out = sanitizePlanFields({ ...base, medicines: [{ name: "Iron", dose: null, frequency: null, days: 9999 }] });
    expect(out.medicines[0]!.days).toBeNull();
    expect(out.uncertain).toContain("medicines.0.days");
  });
});

describe("stripAadhaar", () => {
  it.each(["2345 6789 0123", "234567890123", "2345-6789-0123"])("removes %s", (n) => {
    expect(stripAadhaar(`id ${n} ok`)).toBe("id [removed] ok");
  });
  it("leaves phone numbers, doses and dates alone", () => {
    const s = "Paracetamol 500 mg, review 2026-12-07, call +919000000001";
    expect(stripAadhaar(s)).toBe(s);
  });
});

describe("normalizeIndianPhone", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["+91 98765 43210", "+919876543210"],
    ["098765-43210", "+919876543210"],
    ["919876543210", "+919876543210"],
  ])("%s -> %s", (input, out) => {
    expect(normalizeIndianPhone(input)).toBe(out);
  });
  it.each(["12345", "1234567890", "+1 415 555 0100", "abc"])("rejects %s", (input) => {
    expect(normalizeIndianPhone(input)).toBeNull();
  });
});

describe("IntakeDictationSchema", () => {
  const ok = {
    displayName: "Asha K.",
    phone: "9876543210",
    language: "hi-IN",
    // Today in IST, so the test does not rot as the calendar moves.
    dischargeDate: new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10),
    text: "LSCS done. Paracetamol 500 mg TDS for 5 days.",
  };
  it("accepts a valid request and normalizes the phone", () => {
    const r = IntakeDictationSchema.parse(ok);
    expect(r.phone).toBe("+919876543210");
  });
  it("rejects unknown fields and bad phones", () => {
    expect(IntakeDictationSchema.safeParse({ ...ok, aadhaar: "1" }).success).toBe(false);
    expect(IntakeDictationSchema.safeParse({ ...ok, phone: "123" }).success).toBe(false);
  });
  it("rejects discharge dates far in the past or future", () => {
    const now = Date.parse("2026-11-30T12:00:00+05:30");
    expect(withinDischargeWindow("2026-11-30", now)).toBe(true);
    expect(withinDischargeWindow("2026-10-15", now)).toBe(true);
    expect(withinDischargeWindow("2026-09-01", now)).toBe(false);
    expect(withinDischargeWindow("2026-12-20", now)).toBe(false);
  });

  it("rejects text that is too short or too long", () => {
    expect(IntakeDictationSchema.safeParse({ ...ok, text: "hi" }).success).toBe(false);
    expect(IntakeDictationSchema.safeParse({ ...ok, text: "x".repeat(30_001) }).success).toBe(false);
  });
});

describe("createQuota (per-hospital daily AI cap)", () => {
  it("allows up to the limit per hospital per day", () => {
    const q = createQuota(2);
    const day = new Date("2026-11-30T10:00:00+05:30");
    expect(q.take("h1", day)).toBe(true);
    expect(q.take("h1", day)).toBe(true);
    expect(q.take("h1", day)).toBe(false);
    expect(q.take("h2", day)).toBe(true);
  });
  it("resets on the next IST day", () => {
    const q = createQuota(1);
    expect(q.take("h1", new Date("2026-11-30T23:00:00+05:30"))).toBe(true);
    expect(q.take("h1", new Date("2026-11-30T23:59:00+05:30"))).toBe(false);
    expect(q.take("h1", new Date("2026-12-01T00:05:00+05:30"))).toBe(true);
  });
});

describe("demoExtractPlan (no-key fallback)", () => {
  const text =
    "Mrs Asha, LSCS on 28 Nov. Discharge today. Tab Paracetamol 500 mg TDS x 5 days. " +
    "Tab Cefuroxime 500 mg BD x 5 days. Iron 1 OD for 90 days. Dressing change day 3, suture removal day 7. " +
    "Review in OPD on 2026-12-07.";

  it("finds known medicines with doses", () => {
    const f = demoExtractPlan(text);
    const names = f.medicines.map((m) => m.name.toLowerCase());
    expect(names).toEqual(expect.arrayContaining(["paracetamol", "cefuroxime", "iron"]));
    expect(f.medicines.find((m) => m.name.toLowerCase() === "paracetamol")?.dose).toBe("500 mg");
    expect(f.medicines.find((m) => m.name.toLowerCase() === "paracetamol")?.days).toBe(5);
  });

  it("detects the procedure and follow-up date", () => {
    const f = demoExtractPlan(text);
    expect(f.procedure).toBe("c-section");
    expect(f.followUpDate).toBe("2026-12-07");
  });

  it("puts 'come back if' sentences under warning signs, not wound care", () => {
    const f = demoExtractPlan("LSCS done. Dressing on day 3. Come back if fever or wound discharge.");
    expect(f.warningSigns).toEqual(["Come back if fever or wound discharge."]);
    expect(f.woundCare).toEqual(["Dressing on day 3."]);
  });

  it("marks everything for nurse review", () => {
    expect(demoExtractPlan(text).uncertain).toContain("all");
  });
});
