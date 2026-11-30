import { describe, expect, it } from "vitest";
import { resolvePatient } from "@/lib/intake/resolve-patient";

const TODAY = "2026-11-30";
const NOW = Date.parse("2026-11-30T12:00:00+05:30");
const none = { displayName: null, phone: null, language: null, dischargeDate: null };

describe("resolvePatient (voice-first intake)", () => {
  it("uses what the parser heard when nothing was typed", () => {
    const r = resolvePatient({ typed: {}, heard: { displayName: "Asha K", phone: "+919876543210", language: "ta-IN" }, model: none }, TODAY, NOW);
    expect(r).toEqual({ ok: true, patient: { displayName: "Asha K", phone: "+919876543210", language: "ta-IN", dischargeDate: TODAY } });
  });

  it("falls back to the model, and validates its values in code", () => {
    const r = resolvePatient(
      { typed: {}, heard: {}, model: { displayName: "Meena R.", phone: "98765 43210", language: "kn-IN", dischargeDate: "2026-11-29" } },
      TODAY,
      NOW,
    );
    expect(r).toEqual({ ok: true, patient: { displayName: "Meena R.", phone: "+919876543210", language: "kn-IN", dischargeDate: "2026-11-29" } });
  });

  it("typed values beat heard values, which beat the model", () => {
    const r = resolvePatient(
      { typed: { displayName: "Typed Name" }, heard: { displayName: "Heard Name", phone: "+919000000001" }, model: { ...none, displayName: "Model Name", phone: "9111111111" } },
      TODAY,
      NOW,
    );
    expect(r.ok && r.patient.displayName).toBe("Typed Name");
    expect(r.ok && r.patient.phone).toBe("+919000000001");
  });

  it("rejects a bad model phone or out-of-window date instead of trusting it", () => {
    const r = resolvePatient({ typed: {}, heard: {}, model: { displayName: "A B", phone: "12345", language: null, dischargeDate: "2020-01-01" } }, TODAY, NOW);
    expect(r).toEqual({ ok: false, missing: ["phone"] });
  });

  it("lists what still needs to be said", () => {
    expect(resolvePatient({ typed: {}, heard: {}, model: none }, TODAY, NOW)).toEqual({ ok: false, missing: ["displayName", "phone"] });
  });

  it("refuses a 'name' that is really a number", () => {
    const r = resolvePatient({ typed: {}, heard: { phone: "+919000000001" }, model: { ...none, displayName: "9876543210" } }, TODAY, NOW);
    expect(r).toEqual({ ok: false, missing: ["displayName"] });
  });
});
