import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/redirect";

describe("safeNextPath (no open redirects after sign-in)", () => {
  it.each(["/dashboard", "/intake", "/confirm/abc?x=1"])("keeps our own path %s", (p) => {
    expect(safeNextPath(p)).toBe(p);
  });
  it.each([null, "", "dashboard", "//evil.com", "/\\evil.com", "https://evil.com", "/x://y", "/ok\r\nSet-Cookie:x"])(
    "refuses %s",
    (p) => {
      expect(safeNextPath(p)).toBe("/dashboard");
    },
  );
});
