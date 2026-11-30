import { describe, expect, it, vi } from "vitest";
import { log, redact } from "@/lib/log";

describe("redact", () => {
  it("masks phone numbers, keeping the country code and last 4 digits", () => {
    expect(redact("call +919876543210 now")).toBe("call +91******3210 now");
    expect(redact("9876543210")).toBe("******3210");
  });

  it("redacts OTP-like digit runs and Aadhaar-like 12-digit numbers", () => {
    expect(redact("your code is 482913")).toBe("your code is [redacted]");
    expect(redact("aadhaar 2345 6789 0123")).not.toMatch(/\d{4} \d{4} \d{4}/);
  });

  it("leaves dates and small numbers alone", () => {
    expect(redact("day 3 on 2026-11-30, pain 7")).toBe("day 3 on 2026-11-30, pain 7");
  });
});

describe("log", () => {
  it("drops PHI-bearing keys and redacts string values", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log.error("send_failed", {
      requestId: "r1",
      transcript: "mujhe bukhaar hai",
      phone_e164: "+919876543210",
      note: "retry for +919876543210",
    });
    const line = String(spy.mock.calls[0]?.[0]);
    expect(line).toContain("send_failed");
    expect(line).toContain("r1");
    expect(line).not.toContain("bukhaar");
    expect(line).not.toContain("9876543210");
    spy.mockRestore();
  });

  it("keeps UUID request ids intact so they can be searched", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const id = "4f1c2d3e-1234-4567-8901-123456789012";
    log.info("x", { requestId: id });
    expect(String(spy.mock.calls[0]?.[0])).toContain(id);
    spy.mockRestore();
  });
});
