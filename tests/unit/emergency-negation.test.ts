import { describe, expect, it } from "vitest";
import { detectEmergency } from "@/lib/triage/emergency";

describe("emergency words: Kannada and negation", () => {
  it.each(["ede novu ide", "ಎದೆ ನೋವು ಇದೆ", "tumba rakta hogtide", "ಉಸಿರಾಡಲು ಕಷ್ಟ ಆಗ್ತಿದೆ", "prajne tappidlu"])("%s is red", (t) => {
    expect(detectEmergency(t).emergency).toBe(true);
  });
  it.each([
    "behosh nahi hua",
    "chest pain nahi hai",
    "seene mein dard nahi hai, sab theek",
    "no chest pain, no heavy bleeding",
    "ede novu illa",
    "ಎದೆ ನೋವು ಇಲ್ಲ",
    "nenju vali illai",
    "bahut khoon band ho gaya",
    "not breathless today",
  ])("%s is NOT red", (t) => {
    expect(detectEmergency(t).emergency).toBe(false);
  });
  it("stays red when the 'not' belongs to something else", () => {
    expect(detectEmergency("behosh ho gayi, nahi uth rahi").emergency).toBe(true);
    expect(detectEmergency("saans nahi aa rahi").emergency).toBe(true);
    expect(detectEmergency("no fever but chest pain since morning").emergency).toBe(true);
  });
  it("one negated and one real mention is still red", () => {
    expect(detectEmergency("chest pain nahi hai, par behosh ho gaye").emergency).toBe(true);
  });
});
