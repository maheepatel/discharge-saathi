import { describe, expect, it } from "vitest";
import type { PlanFields } from "@/lib/ai/schemas";
import { answerTeach, buildTeachQuestions, parseYesNo, startTeach, teachReasons } from "@/lib/agent/teach-back";

const fields: PlanFields = {
  procedure: "other",
  dischargeDate: null,
  medicines: [
    { name: "Paracetamol", dose: "500 mg", frequency: "1-0-1", days: 5 },
    { name: "Pantoprazole", dose: "40 mg", frequency: "before breakfast", days: 5 },
  ],
  woundCare: [],
  warningSigns: [],
  activity: [],
  followUpDate: "2026-12-20",
  followUpWith: null,
  notes: "Viral fever",
  uncertain: [],
};

describe("buildTeachQuestions (by code, from the approved plan)", () => {
  it("asks timing, the danger rule and the visit date, with mixed answers", () => {
    const qs = buildTeachQuestions(fields, "en-IN");
    expect(qs.map((q) => q.id)).toEqual(["med_time", "danger", "visit"]);
    // 1-0-1: it asks the afternoon, which is NOT a time to take it.
    expect(qs[0]).toMatchObject({ truth: false });
    expect(qs[0]!.ask).toContain("afternoon");
    expect(qs[1]).toMatchObject({ truth: false });
    expect(qs[2]).toMatchObject({ truth: true });
  });
  it("always has the danger question, even with no medicines", () => {
    const qs = buildTeachQuestions({ ...fields, medicines: [], followUpDate: null }, "hi-IN");
    expect(qs.map((q) => q.id)).toEqual(["danger"]);
  });
});

describe("parseYesNo", () => {
  it.each([["1", true], ["haan", true], ["हाँ", true], ["ஆம்", true], ["ಹೌದು", true], ["2", false], ["nahin", false], ["नहीं", false], ["இல்லை", false], ["maybe", null]])(
    "%s → %s",
    (t, v) => expect(parseYesNo(t as string)).toBe(v),
  );
});

describe("answerTeach", () => {
  it("all right: no flag reasons, ends with praise", () => {
    let { state } = startTeach(fields, "en-IN", 0);
    let step = answerTeach(state, "2", "en-IN"); // afternoon? no
    step = answerTeach(step.state, "no", "en-IN"); // wait for the visit? no
    step = answerTeach(step.state, "yes", "en-IN"); // visit date? yes
    state = step.state;
    expect(step.finished).toBe(true);
    expect(step.message).toContain("All correct");
    expect(teachReasons(state)).toEqual([]);
  });
  it("a wrong answer gets the correct fact and a reason for the nurse", () => {
    const { state } = startTeach(fields, "en-IN", 0);
    const step = answerTeach(state, "1", "en-IN"); // says afternoon: wrong
    expect(step.message).toContain("Please note");
    expect(step.message).toContain("not");
    expect(step.state.wrong).toEqual(["med_time"]);
    expect(teachReasons(step.state)[0]).toContain("Medicine timing");
  });
  it("asks again once when unclear, then counts it as not understood", () => {
    const { state } = startTeach(fields, "en-IN", 0);
    const again = answerTeach(state, "hmm", "en-IN");
    expect(again.state.index).toBe(0);
    expect(again.message).toContain("1 (yes)");
    const moved = answerTeach(again.state, "hmm", "en-IN");
    expect(moved.state.index).toBe(1);
    expect(moved.state.wrong).toEqual(["med_time"]);
  });
});
