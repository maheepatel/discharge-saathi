import { beforeEach, describe, expect, it } from "vitest";
import { stoppedText, wantsStop } from "@/lib/agent/conversation";
import { recipients } from "@/lib/agent/whatsapp-agent";
import { emptyPlanFields } from "@/lib/ai/schemas";
import { cleanEdit, PlanEditSchema } from "@/lib/db/edit-plan";
import type { PatientRow } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";

describe("STOP opt-out words", () => {
  it.each(["STOP", "stop", "Stop.", "unsubscribe", "band karo", "बंद करो", "बंद", "நிறுத்து", "ನಿಲ್ಲಿಸಿ"])("%s stops messages", (t) => {
    expect(wantsStop(t)).toBe(true);
  });
  it.each(["stop the bleeding?", "how do I stop the pain", "", "start ABCD1234", "fever since morning"])("%s is not an opt-out", (t) => {
    expect(wantsStop(t)).toBe(false);
  });
  it("confirms in every language and points to 108", () => {
    for (const l of ["hi-IN", "ta-IN", "kn-IN", "en-IN"] as const) expect(stoppedText(l)).toContain("108");
  });
});

describe("who gets messages (demo store)", () => {
  const patient = (id: string, phone: string): PatientRow => ({
    id,
    hospital_id: "00000000-0000-4000-8000-000000000001",
    display_name: "Test",
    phone_e164: phone,
    language: "en-IN",
    procedure: "other",
    discharge_date: "2026-12-01",
    status: "approved",
  });
  const A = patient("11111111-1111-4111-8111-111111111111", "+919000000001");
  const B = patient("22222222-2222-4222-8222-222222222222", "+919000000002");
  const tester = "+917000000099";

  beforeEach(() => {
    const s = demoStore();
    s.contacts = [
      { patient_id: A.id, phone_e164: tester },
      { patient_id: B.id, phone_e164: tester },
    ];
  });

  it("a phone linked to two patients gets one message per run", async () => {
    const reached = new Set<string>();
    expect(await recipients(A, reached)).toEqual([A.phone_e164, tester]);
    expect(await recipients(B, reached)).toEqual([B.phone_e164]);
  });

  it("a phone that sent STOP gets nothing, even as the patient's own number", async () => {
    const s = demoStore();
    s.contacts[0]!.opted_out = true;
    s.contacts.push({ patient_id: B.id, phone_e164: B.phone_e164, opted_out: true });
    expect(await recipients(A)).toEqual([A.phone_e164]);
    expect(await recipients(B)).toEqual([tester]);
  });
});

describe("staff edits to a draft plan", () => {
  it("cleans the edit the same way as AI output and marks it checked", () => {
    const out = cleanEdit({
      ...emptyPlanFields(),
      medicines: [
        { name: " Tab Paracetamol ", dose: " 500 mg ", frequency: "", days: 5 },
        { name: "   ", dose: null, frequency: null, days: null },
      ],
      followUpDate: "2026-02-30",
      followUpWith: "  ",
      notes: "Dengue fever. Aadhaar 2345 6789 0123",
      uncertain: ["medicines.0.dose"],
    });
    expect(out.medicines).toEqual([{ name: "Paracetamol", dose: "500 mg", frequency: null, days: 5 }]);
    expect(out.followUpDate).toBeNull(); // not a real date
    expect(out.followUpWith).toBeNull();
    expect(out.notes).not.toMatch(/2345 6789 0123/);
    expect(out.uncertain).toEqual(["followUpDate"]);
  });

  it("refuses oversized edits and unknown keys (strict schema)", () => {
    const many = Array.from({ length: 21 }, () => ({ name: "X", dose: null, frequency: null, days: null }));
    expect(PlanEditSchema.safeParse({ ...emptyPlanFields(), medicines: many }).success).toBe(false);
    expect(PlanEditSchema.safeParse({ ...emptyPlanFields(), woundCare: ["x".repeat(301)] }).success).toBe(false);
    expect(PlanEditSchema.safeParse({ ...emptyPlanFields(), extraEvilKey: true }).success).toBe(false);
    expect(PlanEditSchema.safeParse(emptyPlanFields()).success).toBe(true);
  });
});
