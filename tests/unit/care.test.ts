import { describe, expect, it } from "vitest";
import { askMissingMessage, careQuestionsEn, careTypeOf, CARE_TYPES, question, RULEBOOKS, startMessage } from "@/lib/agent/care";
import { languageIntent, summaryEnglish, wantsSummary } from "@/lib/agent/conversation";
import { demoExtractPlan } from "@/lib/ai/demo-extract";
import type { PlanFields } from "@/lib/ai/schemas";
import { triage } from "@/lib/triage/rules-engine";
import { ANSWER_FIELDS, type CheckinAnswers } from "@/lib/triage/types";

const plan = (over: Partial<PlanFields> = {}): PlanFields => ({
  procedure: "other", dischargeDate: "2026-11-30", medicines: [], woundCare: [], warningSigns: [], activity: [],
  followUpDate: null, followUpWith: null, notes: null, uncertain: [], ...over,
});

describe("careTypeOf (picked by code from the plan's own words)", () => {
  it.each([
    ["Dengue fever, platelets 62,000", "dengue"],
    ["डेंगू के बाद छुट्टी", "dengue"],
    ["P. vivax malaria, artemether-lumefantrine", "fever"],
    ["Laparoscopic appendectomy, port wounds sutured", "surgery"],
    ["ORIF left femur with plate after road accident", "fracture"],
    ["Pregnancy 32 weeks with anaemia", "pregnancy"],
    ["ಗರ್ಭಿಣಿ 32 ವಾರ", "pregnancy"],
    ["Bronchitis, cough syrup", "respiratory"],
    ["Viral fever with cold and cough", "respiratory"],
  ])("%s -> %s", (raw, want) => {
    expect(careTypeOf("other", plan(), raw)).toBe(want);
  });
  it("uses the C-section procedure first", () => {
    expect(careTypeOf("c-section", plan({ notes: "dengue" }), null)).toBe("c-section");
  });
  it("reads the approved fields when there is no raw text", () => {
    expect(careTypeOf("other", plan({ medicines: [{ name: "Primaquine", dose: "15 mg", frequency: "once daily", days: 14 }] }), null)).toBe("fever");
  });
  it("a surgery whose warning signs mention fever is still surgery", () => {
    expect(careTypeOf("other", plan({ warningSigns: ["Fever above 38°C", "Pus at the wound"] }), "Laparoscopic appendectomy")).toBe("surgery");
  });
});

describe("rulebooks", () => {
  const all = (v: boolean): CheckinAnswers => Object.fromEntries(ANSWER_FIELDS.map((f) => [f, f === "pain" ? 0 : f === "medicinesTaken" ? true : v]));
  it.each(CARE_TYPES)("%s: all clear is green; every red rule fires on its own", (care) => {
    const book = RULEBOOKS[care];
    expect(triage(book, all(false)).status === "complete" && triage(book, all(false))).toMatchObject({ level: "green" });
    for (const rule of book.rules.filter((x) => x.level === "red")) {
      const a = { ...all(false) } as Record<string, unknown>;
      for (const c of rule.all) a[c.field] = c.value;
      expect(triage(book, a as CheckinAnswers)).toMatchObject({ status: "complete", level: "red" });
    }
  });
  it("dengue asks about dengue warning signs, not stitches", () => {
    expect(RULEBOOKS.dengue.required).toEqual(["gumBleeding", "vomiting", "abdominalPain"]);
    expect(careQuestionsEn("pregnancy").join(" ")).toMatch(/baby moving less/);
  });
  it("new rulebooks are clearly marked as drafts until a clinician signs", () => {
    for (const care of ["surgery", "dengue", "fever", "fracture", "pregnancy", "general"] as const) expect(RULEBOOKS[care].signedBy).toMatch(/DRAFT/);
  });
});

describe("questions in every language", () => {
  it("every field has a question in all 4 languages", () => {
    for (const f of ANSWER_FIELDS) for (const lang of ["hi-IN", "ta-IN", "kn-IN", "en-IN"] as const) expect(question(lang, f).length).toBeGreaterThan(8);
  });
  it("the opener lists this care type's own questions, numbered", () => {
    const m = startMessage("hi-IN", "Sunrise", "dengue");
    expect(m).toContain("मसूड़ों");
    expect(m).toContain("1️⃣");
    expect(m).not.toContain("टांकों");
  });
  it("re-asks all missing fields in one numbered message", () => {
    const m = askMissingMessage("en-IN", ["fever", "pain"]);
    expect(m).toContain("1️⃣");
    expect(m).toContain("2️⃣");
    expect(m).toContain("fever");
    expect(m).toContain("pain");
  });
  it("demo fallback reads Indian brands and spoken dose codes", () => {
    const f = demoExtractPlan("Tab Dolo 650 one-one-one for five days. Pan 40 one-zero-zero before breakfast for 5 days. Amoxicillin 500 mg BD.");
    expect(f.medicines.map((m) => m.name)).toEqual(["Dolo 650 (Paracetamol)", "Amoxicillin", "Pantoprazole"]);
    expect(f.medicines[0]).toMatchObject({ dose: "650 mg", frequency: "1-1-1", days: 5 });
    expect(f.medicines[1]).toMatchObject({ dose: "500 mg", frequency: "twice a day", days: null });
    expect(f.medicines[2]).toMatchObject({ dose: "40 mg", frequency: "1-0-0", days: 5 });
  });
});

describe("LANGUAGE and SUMMARY on WhatsApp", () => {
  it.each([["Tamil", "ta-IN"], ["தமிழ்", "ta-IN"], ["in Kannada please", "kn-IN"], ["हिंदी", "hi-IN"], ["English.", "en-IN"]])("%s -> %s", (t, want) => {
    expect(languageIntent(t, false)).toBe(want);
  });
  it("numbers pick a language only right after the menu", () => {
    expect(languageIntent("language", false)).toBe("menu");
    expect(languageIntent("2", true)).toBe("ta-IN");
    expect(languageIntent("2", false)).toBeNull();
  });
  it("a normal check-in reply is not a language switch", () => {
    expect(languageIntent("no fever, pain 3", false)).toBeNull();
    expect(languageIntent("I speak Hindi but my daughter reads Tamil", false)).toBeNull();
  });
  it.each(["SUMMARY", "summary batao", "डिस्चार्ज में क्या लिखा है?", "எனது சுருக்கம்", "ಸಾರಾಂಶ ಹೇಳಿ"])("%s asks for the summary", (t) => {
    expect(wantsSummary(t)).toBe(true);
  });
  it("the spoken summary comes only from the approved fields", () => {
    const s = summaryEnglish(plan({
      medicines: [{ name: "Paracetamol", dose: "650 mg", frequency: "three times a day", days: 5 }],
      warningSigns: ["Bleeding gums"], followUpDate: "2026-12-06", followUpWith: "Dr Rao",
    }), "Sunrise Hospital");
    expect(s).toContain("Paracetamol, 1 tablet, morning, afternoon and night, for 5 days");
    expect(s).not.toContain("650 mg"); // the family hears how many, not the strength
    expect(s).toContain("Bleeding gums");
    expect(s).toContain("6 December, with Dr Rao");
    expect(s).toContain("108");
  });
});
