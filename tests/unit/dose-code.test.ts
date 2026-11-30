import { describe, expect, it } from "vitest";
import { doseCode } from "@/lib/text/dose-code";

describe("doseCode (Indian M-A-N notation)", () => {
  it.each([
    ["once a day", "1-0-0"],
    ["OD", "1-0-0"],
    ["once a day before breakfast", "1-0-0"],
    ["twice a day", "1-0-1"],
    ["BD", "1-0-1"],
    ["two times daily", "1-0-1"],
    ["three times a day", "1-1-1"],
    ["TDS", "1-1-1"],
    ["thrice daily", "1-1-1"],
    ["four times a day", "1-1-1-1"],
    ["QID", "1-1-1-1"],
    ["at bedtime", "0-0-1"],
    ["once at night", "0-0-1"],
    ["HS", "0-0-1"],
    ["only when needed", "SOS"],
    ["SOS", "SOS"],
    ["1-0-1", "1-0-1"],
    ["0 - 1 - 0", "0-1-0"],
  ])("%s → %s", (input, code) => {
    expect(doseCode(input).code).toBe(code);
  });

  it("reads food timing", () => {
    expect(doseCode("once a day before breakfast").food).toBe("Before food");
    expect(doseCode("twice a day after meals").food).toBe("After food");
    expect(doseCode("BD").food).toBeNull();
  });

  it("returns null for unknown or missing frequency", () => {
    expect(doseCode(null).code).toBeNull();
    expect(doseCode("as advised").code).toBeNull();
  });
});

describe("doseCode (spoken)", () => {
  it("reads spoken digit codes", () => {
    expect(doseCode("one-one-one for five days").code).toBe("1-1-1");
    expect(doseCode("one zero one after food")).toEqual({ code: "1-0-1", food: "After food" });
    expect(doseCode("once daily").code).toBe("1-0-0");
  });
});
