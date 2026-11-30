import { describe, expect, it } from "vitest";
import rulebookJson from "@/content/rules/c-section.json";
import { parseRulebook, triage } from "@/lib/triage/rules-engine";

const book = parseRulebook(rulebookJson);

describe("parseRulebook", () => {
  it("accepts the shipped C-section rulebook", () => {
    expect(book.rules.length).toBeGreaterThan(0);
  });

  it("rejects duplicate rule ids", () => {
    const dup = { ...rulebookJson, rules: [rulebookJson.rules[0], rulebookJson.rules[0]] };
    expect(() => parseRulebook(dup)).toThrow(/Duplicate rule id/);
  });

  it("rejects unknown fields (strict schema)", () => {
    expect(() => parseRulebook({ ...rulebookJson, extra: true })).toThrow();
  });
});

describe("triage", () => {
  it("fever + wound discharge is red even before pain is answered", () => {
    const r = triage(book, { fever: true, woundDischarge: true });
    expect(r).toMatchObject({ status: "complete", level: "red" });
    if (r.status === "complete") expect(r.firedRules).toContain("R1");
  });

  it("pain of 7 is red", () => {
    const r = triage(book, { fever: false, woundDischarge: false, pain: 7 });
    expect(r).toMatchObject({ status: "complete", level: "red", firedRules: ["R2"] });
  });

  it("asks only for the missing required field", () => {
    const r = triage(book, { fever: false, woundDischarge: false });
    expect(r).toEqual({ status: "needs_more", missing: ["pain"], firedRules: [] });
  });

  it("treats an unclear (null) answer as missing", () => {
    const r = triage(book, { fever: null, woundDischarge: false, pain: 2 });
    expect(r.status).toBe("needs_more");
    if (r.status === "needs_more") expect(r.missing).toEqual(["fever"]);
  });

  it("one symptom is amber", () => {
    const r = triage(book, { fever: true, woundDischarge: false, pain: 2 });
    expect(r).toMatchObject({ status: "complete", level: "amber", firedRules: ["A1"] });
  });

  it("nothing wrong is green", () => {
    const r = triage(book, { fever: false, woundDischarge: false, pain: 1, medicinesTaken: true });
    expect(r).toEqual({ status: "complete", level: "green", firedRules: [], reasons: [] });
  });

  it("still-unanswered fields on the final attempt become amber, never green", () => {
    const r = triage(book, { fever: false, woundDischarge: false }, { finalAttempt: true });
    expect(r).toMatchObject({ status: "complete", level: "amber" });
    if (r.status === "complete") expect(r.firedRules).toContain("UNANSWERED");
  });

  it("emergency words are red regardless of answers", () => {
    const r = triage(book, { fever: false, woundDischarge: false, pain: 0 }, { emergency: true });
    expect(r).toMatchObject({ status: "complete", level: "red", firedRules: ["EMERGENCY"] });
  });

  it("missed medicines are amber", () => {
    const r = triage(book, { fever: false, woundDischarge: false, pain: 1, medicinesTaken: false });
    expect(r).toMatchObject({ level: "amber", firedRules: ["A5"] });
  });

  it("pain boundary: 4 is amber, 6 is amber, 3 is green", () => {
    const base = { fever: false, woundDischarge: false } as const;
    expect(triage(book, { ...base, pain: 4 })).toMatchObject({ level: "amber" });
    expect(triage(book, { ...base, pain: 6 })).toMatchObject({ level: "amber" });
    expect(triage(book, { ...base, pain: 3 })).toMatchObject({ level: "green" });
  });
});
