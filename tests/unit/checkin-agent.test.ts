import { describe, expect, it } from "vitest";
import rulebookJson from "@/content/rules/c-section.json";
import { nextTurn, toCheckinAnswers, type AnswerExtraction, type Conversation } from "@/lib/agent/checkin-agent";
import { agentText } from "@/lib/agent/messages";
import { parseRulebook } from "@/lib/triage/rules-engine";

const book = parseRulebook(rulebookJson);
const fresh = (): Conversation => ({ answers: {}, asks: 1, startedAt: 0, done: false });
const none: AnswerExtraction = { fever: "not_said", woundDischarge: "not_said", woundRedness: "not_said", bleeding: "not_said", pain: null, medicinesTaken: "not_said",
  gumBleeding: "not_said", vomiting: "not_said", abdominalPain: "not_said", drowsy: "not_said", breathless: "not_said", numbness: "not_said",
  swelling: "not_said", babyMovementReduced: "not_said", vaginalBleeding: "not_said", headacheVision: "not_said", cough: "not_said",
  chestPain: "not_said", lowSugar: "not_said", highSugar: "not_said", looseMotions: "not_said", lessUrine: "not_said" };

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

describe("check-in reply without the AI (rule reader)", () => {
  it("reads keyword answers in English, Hinglish and Hindi", async () => {
    const { ruleAnswers } = await import("@/lib/agent/answer-rules");
    expect(ruleAnswers("No fever, no pus from the wound, pain 3", ["fever", "woundDischarge", "pain"])).toEqual({ fever: false, woundDischarge: false, pain: 3 });
    expect(ruleAnswers("bukhar hai, ulti nahi, bahut sust nahi hai", ["fever", "vomiting", "drowsy"])).toEqual({ fever: true, vomiting: false, drowsy: false });
    expect(ruleAnswers("बुखार नहीं है। दर्द 2 है।", ["fever", "woundDischarge", "pain"])).toMatchObject({ fever: false, pain: 2 });
  });
  it("reads numbered or ordered answers", async () => {
    const { ruleAnswers } = await import("@/lib/agent/answer-rules");
    expect(ruleAnswers("1 no 2 no 3 yes", ["chestPain", "breathless", "swelling"])).toEqual({ chestPain: false, breathless: false, swelling: true });
    expect(ruleAnswers("नहीं, नहीं, हाँ", ["lowSugar", "highSugar", "medicinesTaken"])).toEqual({ lowSugar: false, highSugar: false, medicinesTaken: true });
  });
  it("knows the commands", async () => {
    const { wantsQuestions, wantsReminder } = await import("@/lib/agent/answer-rules");
    expect(wantsQuestions("ask questions")).toBe(true);
    expect(wantsQuestions("सवाल पूछो")).toBe(true);
    expect(wantsQuestions("I have fever")).toBe(false);
    expect(wantsReminder("reminder")).toBe(true);
    expect(wantsReminder("abhi kaun si dawai leni hai")).toBe(true);
  });
  it("picks heart, diabetes and stomach questions from the plan", async () => {
    const { careTypeOf, RULEBOOKS } = await import("@/lib/agent/care");
    expect(careTypeOf("other", null, "Unstable angina, PTCA with stent")).toBe("heart");
    expect(careTypeOf("other", null, "Uncontrolled type 2 diabetes, on insulin")).toBe("diabetes");
    expect(careTypeOf("other", null, "Acute gastroenteritis with dehydration, ORS")).toBe("gastro");
    expect(RULEBOOKS.diabetes.required).toEqual(["lowSugar", "highSugar", "medicinesTaken"]);
  });
});

describe("rule reader keyword path alone", () => {
  it("does not need the ordered fallback for negated keywords", async () => {
    const { ruleAnswers } = await import("@/lib/agent/answer-rules");
    expect(ruleAnswers("no fever", ["fever", "woundDischarge", "pain"])).toEqual({ fever: false });
    expect(ruleAnswers("seene mein dard hai", ["chestPain", "breathless", "swelling"])).toEqual({ chestPain: true });
  });
});

describe("question and recap messages", () => {
  it("asks the illness's 3 questions and asks for one voice note", async () => {
    const { startMessage, heardRecap } = await import("@/lib/agent/care");
    const m = startMessage("en-IN", "City Hospital", "heart");
    expect(m).toContain("chest pain");
    expect(m).toContain("3️⃣");
    expect(m).toContain("ONE voice note");
    const r = heardRecap("hi-IN", { chestPain: true, breathless: false, swelling: false }, ["chestPain", "breathless", "swelling"], "red");
    expect(r.split("\n")[1]).toMatch(/^⚠️ .*सीने.* → \*हाँ\*$/);
    expect(r).toContain("🔴");
  });
});
