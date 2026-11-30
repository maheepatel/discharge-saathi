import { describe, expect, it } from "vitest";
import { signDemoSession, verifyDemoSession, type DemoSessionPayload } from "@/lib/auth/demo-session";

const secret = "a".repeat(32);
const payload: DemoSessionPayload = {
  sub: "00000000-0000-4000-8000-000000000101",
  hid: "00000000-0000-4000-8000-000000000001",
  role: "nurse",
  name: "Demo Nurse",
  exp: 2_000,
};

describe("demo session tokens", () => {
  it("round-trips a valid token before expiry", () => {
    const token = signDemoSession(payload, secret);
    expect(verifyDemoSession(token, secret, 1_000)).toEqual(payload);
  });

  it("rejects an expired token", () => {
    expect(verifyDemoSession(signDemoSession(payload, secret), secret, 2_000)).toBeNull();
  });

  it("rejects a token signed with another secret", () => {
    expect(verifyDemoSession(signDemoSession(payload, secret), "b".repeat(32), 1_000)).toBeNull();
  });

  it("rejects a tampered payload (role escalation)", () => {
    const token = signDemoSession(payload, secret);
    const [, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...payload, role: "admin" })).toString("base64url");
    expect(verifyDemoSession(`${forged}.${sig}`, secret, 1_000)).toBeNull();
  });

  it.each(["", "abc", "a.b.c", ".", "x.", "%%%.%%%"])("rejects garbage: %s", (t) => {
    expect(verifyDemoSession(t, secret, 1_000)).toBeNull();
  });

  it("rejects a validly signed payload with extra fields", () => {
    const token = signDemoSession({ ...payload, extra: 1 } as DemoSessionPayload, secret);
    expect(verifyDemoSession(token, secret, 1_000)).toBeNull();
  });

  it("refuses to sign with a short secret", () => {
    expect(() => signDemoSession(payload, "short")).toThrow();
  });
});
