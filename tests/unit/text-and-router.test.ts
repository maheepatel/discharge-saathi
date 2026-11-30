import { describe, expect, it } from "vitest";
import { maskPhone, normalizeText, redactSensitive } from "@/lib/text/normalize";
import { chooseSttProvider } from "@/lib/speech/router";

describe("maskPhone", () => {
  it("keeps the country code and last four digits", () => {
    expect(maskPhone("+91 98765 43210")).toBe("+91******3210");
  });
  it("fully masks junk", () => {
    expect(maskPhone("abc")).toBe("***");
  });
});

describe("redactSensitive", () => {
  it("redacts OTP-like codes and Aadhaar-like numbers", () => {
    expect(redactSensitive("otp 482913")).toBe("otp [REDACTED]");
    expect(redactSensitive("aadhaar 1234 5678 9012")).toBe("aadhaar [REDACTED-12]");
  });
  it("leaves short numbers like pain scores alone", () => {
    expect(redactSensitive("dard 7 hai")).toBe("dard 7 hai");
  });
});

describe("normalizeText", () => {
  it("lowercases, strips punctuation and zero-width characters", () => {
    expect(normalizeText("  Bu​khaar!! HAI  ")).toBe("bukhaar hai");
  });
});

describe("chooseSttProvider", () => {
  it("uses Wispr for Hindi when available", () => {
    expect(chooseSttProvider("hi-IN", { wisprAvailable: true })).toBe("wispr");
  });
  it("uses Sarvam for Tamil", () => {
    expect(chooseSttProvider("ta-IN", { wisprAvailable: true })).toBe("sarvam");
  });
  it("uses Sarvam when Wispr is unavailable or just failed", () => {
    expect(chooseSttProvider("hi-IN", { wisprAvailable: false })).toBe("sarvam");
    expect(chooseSttProvider("hi-IN", { wisprAvailable: true, previousFailure: "wispr" })).toBe("sarvam");
  });
});
