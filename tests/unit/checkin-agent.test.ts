import { describe, expect, it } from "vitest";
import rulebookJson from "@/content/rules/c-section.json";
import { nextTurn, toCheckinAnswers, type AnswerExtraction, type Conversation } from "@/lib/agent/checkin-agent";
import { agentText } from "@/lib/agent/messages";
import { parseRulebook } from "@/lib/triage/rules-engine";

const book = parseRulebook(rulebookJson);
const fresh = (): Conversation => ({ answers: {}, asks: 1, startedAt: 0, done: false });
const none: AnswerExtraction = { fever: "not_said", woundDischarge: "not_said", woundRedness: "not_said", bleeding: "not_said", pain: null, medicinesTaken: "not_said",
  gumBleeding: "not_said", vomiting: "not_said", abdominalPain: "not_said", drowsy: "not_said", breathless: "not_said", numbness: "not_said",
  swelling: "not_said", babyMovementReduced: "not_said", vaginalBleeding: "not_said", headacheVision: "not_said", cough: "not_said" };

describe("toCheckinAnswers", () => {
  it("keeps only what was said; 'not_said' is not 'no'", () => {
    expect(toCheckinAnswers({ ...none, fever: "yes", pain: 4 })).toEqual({ fever: true, pain: 4 });
  });
  it("drops an impossible pain score instead of guessing", () => {
    expect(toCheckinAnswers({ ...none, pain: 42 })).toEqual({});
  });
});

describe("nextTurn", () => {
  it("fever + wound discharge → red R1, even before pain is known", () => {
    const t = nextTurn(book, fresh(), { fever: true, woundDischarge: true }, false);
    expect(t).toMatchObject({ kind: "done", level: "red", rules: ["R1"] });
  });
  it("emergency words → red immediately", () => {
    expect(nextTurn(book, fresh(), {}, true)).toMatchObject({ kind: "done", level: "red", rules: ["EMERGENCY"] });
  });
  it("asks only for what is still missing", () => {
    const t = nextTurn(book, fresh(), { fever: false }, false);
    expect(t).toEqual({ kind: "ask", missing: ["woundDischarge", "pain"], answers: { fever: false } });
  });
  it("remembers earlier answers across messages", () => {
    const convo = { ...fresh(), answers: { fever: false, woundDischarge: false } };
    expect(nextTurn(book, convo, { pain: 2 }, false)).toMatchObject({ kind: "done", level: "green" });
  });
  it("after asking twice, still-missing answers become amber (nurse checks)", () => {
    const convo = { ...fresh(), asks: 2, answers: { fever: false } };
    expect(nextTurn(book, convo, {}, false)).toMatchObject({ kind: "done", level: "amber" });
  });
});

describe("agentText", () => {
  it("has every message in all four languages", () => {
    for (const lang of ["hi-IN", "ta-IN", "kn-IN", "en-IN"] as const) {
      for (const key of ["start", "fever", "woundDischarge", "pain", "green", "amber", "red", "unknown", "notApproved", "voiceFailed"] as const) {
        expect(agentText(lang, key, "Test Hospital").length).toBeGreaterThan(5);
      }
    }
  });
  it("red always says 108", () => {
    for (const lang of ["hi-IN", "ta-IN", "kn-IN", "en-IN"] as const) expect(agentText(lang, "red", "X")).toContain("108");
  });
});
