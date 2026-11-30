import { describe, expect, it } from "vitest";
import benefitsJson from "@/content/benefits/benefits.json";
import { BENEFIT_INTENTS, lookupBenefit, parseBenefitsTable } from "@/lib/benefits/lookup";

const table = parseBenefitsTable(benefitsJson);

describe("benefits table", () => {
  it("every entry has a source and both languages", () => {
    for (const e of table.entries) {
      expect(e.source.length).toBeGreaterThan(5);
      expect(e.answer["hi-IN"].length).toBeGreaterThan(10);
      expect(e.answer["ta-IN"].length).toBeGreaterThan(10);
    }
  });

  it("covers every intent except unknown", () => {
    const covered = new Set(table.entries.map((e) => e.intent));
    for (const intent of BENEFIT_INTENTS) {
      if (intent !== "unknown") expect(covered.has(intent)).toBe(true);
    }
  });

  it("answers the PM-JAY extra-charge question with the helpline and a source", () => {
    const a = lookupBenefit(table, "pmjay_extra_charge", "hi-IN");
    expect(a.text).toContain("14555");
    expect(a.source).toMatch(/PM-JAY/);
    expect(a.certainty).toBe("high");
  });

  it("never promises free care to a patient with no scheme", () => {
    const a = lookupBenefit(table, "no_scheme_infection", "hi-IN");
    expect(a.certainty).toBe("never_promise");
    expect(a.text.toLowerCase()).not.toMatch(/\bmuft hai\b.*\bhospital\b/);
  });

  it("falls back to the helpline for unknown questions", () => {
    const a = lookupBenefit(table, "unknown", "ta-IN");
    expect(a).toMatchObject({ intent: "unknown", certainty: "fallback", source: null });
    expect(a.text).toContain("14555");
  });

  it("rejects a table with a duplicate intent", () => {
    const dup = { ...benefitsJson, entries: [benefitsJson.entries[0], benefitsJson.entries[0]] };
    expect(() => parseBenefitsTable(dup)).toThrow(/Duplicate/);
  });
});

describe("languages beyond Hindi and Tamil", () => {

  it("answers in English", () => {
    const a = lookupBenefit(table, "pmjay_extra_charge", "en-IN");
    expect(a.language).toBe("en-IN");
    expect(a.text).toContain("14555");
  });
  it("falls back to English for Kannada until a reviewed translation exists", () => {
    const a = lookupBenefit(table, "pmjay_extra_charge", "kn-IN");
    expect(a.language).toBe("en-IN");
    expect(a.text.length).toBeGreaterThan(10);
  });
  it("the fallback answer also falls back", () => {
    expect(lookupBenefit(table, "unknown", "kn-IN").language).toBe("en-IN");
  });
});
