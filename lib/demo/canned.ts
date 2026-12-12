import type { CheckinAnswers, Level } from "@/lib/triage/types";

// Recorded-style family replies for the demo, each with the answers Part B's
// extraction should produce and the level the rules must give. Used by the
// "simulate reply" demo tool and by tests (they double as a small triage eval).

export type DemoScenario = {
  id: string;
  label: string;
  transcript: string;
  answers: CheckinAnswers;
  expected: Level;
  /** Which rulebook the expected level is for (default C-section). */
  care?: "dengue";
};

export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  {
    id: "fine",
    label: "All fine",
    transcript: "Sab theek hai. Bukhaar nahi hai, tanke sookhe hain, dard 2 hai. Dawai le rahi hoon.",
    answers: { fever: false, woundDischarge: false, pain: 2, medicinesTaken: true },
    expected: "green",
  },
  {
    id: "fever_discharge",
    label: "Fever + wound discharge",
    transcript: "Kal raat se bukhaar hai aur tanke se paani aa raha hai. Dard 5 hai.",
    answers: { fever: true, woundDischarge: true, pain: 5 },
    expected: "red",
  },
  {
    id: "pain_8",
    label: "Severe pain (8/10)",
    transcript: "Bukhaar nahi, tanke theek, par dard bahut hai, aath.",
    answers: { fever: false, woundDischarge: false, pain: 8 },
    expected: "red",
  },
  {
    id: "redness",
    label: "Redness and fluid, mild pain",
    transcript: "Tanke ke paas thoda laal hai aur thoda paani nikal raha hai. Bukhaar nahi. Dard teen.",
    answers: { fever: false, woundDischarge: true, woundRedness: true, pain: 3 },
    expected: "amber",
  },
  {
    id: "unclear",
    label: "Unclear reply",
    transcript: "Haan woh... pata nahi.",
    answers: {},
    expected: "amber",
  },
  {
    id: "dengue_bleeding",
    label: "Dengue: gum bleeding",
    transcript: "Kal se bukhar hai aur masoodon se khoon aa raha hai. Ulti nahi, pet mein dard nahi.",
    answers: { gumBleeding: true, vomiting: false, abdominalPain: false },
    expected: "red",
    care: "dengue",
  },
  {
    id: "emergency",
    label: "Emergency words",
    transcript: "Woh behosh ho gayi, saans lene mein dikkat ho rahi hai.",
    answers: {},
    expected: "red",
  },
];

export const DEMO_SCENARIO_IDS = DEMO_SCENARIOS.map((s) => s.id) as [string, ...string[]];
