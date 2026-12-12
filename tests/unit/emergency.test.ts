import { describe, expect, it } from "vitest";
import { detectEmergency } from "@/lib/triage/emergency";

describe("detectEmergency", () => {
  it.each([
    "Usko saans lene mein dikkat ho rahi hai",
    "वो बेहोश हो गई",
    "tanke se bahut khoon aa raha hai",
    "seene mein dard hai",
    "அம்மாவுக்கு மூச்சு விட முடியல",
    "she fainted in the bathroom",
    "Behosh!!",
    "ಉಸಿರಾಟದ ತೊಂದರೆ ಇದೆ",
    "hechhu rakta barutide",
    "ede novu tumba ide",
  ])("flags: %s", (text) => {
    expect(detectEmergency(text).emergency).toBe(true);
  });

  it.each([
    "saans theek hai, thoda bukhaar hai",
    "sab theek hai",
    "konjam kaichal irukku",
    "dard 3 hai",
  ])("does not flag ordinary replies: %s", (text) => {
    expect(detectEmergency(text).emergency).toBe(false);
  });

  it("ignores zero-width characters inserted to dodge detection", () => {
    expect(detectEmergency("be​hosh").emergency).toBe(true);
  });
});
