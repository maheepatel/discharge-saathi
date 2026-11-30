import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWhatsAppSignature } from "@/lib/channels/whatsapp-signature";

const secret = "test-app-secret-not-real";
const body = '{"object":"whatsapp_business_account","entry":[]}';
const sign = (b: string, s = secret) => `sha256=${createHmac("sha256", s).update(b).digest("hex")}`;

describe("verifyWhatsAppSignature", () => {
  it("accepts a correct signature", () => {
    expect(verifyWhatsAppSignature(body, sign(body), secret)).toBe(true);
  });

  it("rejects a single changed byte in the body", () => {
    const tampered = body.replace("entry", "entrY");
    expect(verifyWhatsAppSignature(tampered, sign(body), secret)).toBe(false);
  });

  it("rejects every single-byte change (exhaustive over the body)", () => {
    const header = sign(body);
    for (let i = 0; i < body.length; i++) {
      const changed = body.slice(0, i) + String.fromCharCode(body.charCodeAt(i) ^ 1) + body.slice(i + 1);
      expect(verifyWhatsAppSignature(changed, header, secret)).toBe(false);
    }
  });

  it("rejects the wrong secret", () => {
    expect(verifyWhatsAppSignature(body, sign(body, "other"), secret)).toBe(false);
  });

  it("fails closed on missing header, missing secret or bad format", () => {
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, sign(body), undefined)).toBe(false);
    expect(verifyWhatsAppSignature(body, "sha1=abc", secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, "sha256=zz", secret)).toBe(false);
  });

  it("works on raw bytes", () => {
    expect(verifyWhatsAppSignature(new TextEncoder().encode(body), sign(body), secret)).toBe(true);
  });
});
