import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config/env", () => ({ env: { DEMO_MODE: true, MESSAGING_PAUSED: false } }));
const sent: { to: string; text: string }[] = [];
vi.mock("@/lib/channels/sms", () => ({
  sendSms: async (to: string, text: string) => {
    sent.push({ to, text });
    return true;
  },
}));

import { __resetSmsBackupMemory, onWhatsAppStatus, SMS_BACKUP_AFTER_MS, sweepUndelivered, trackForBackup } from "@/lib/agent/sms-backup";
import { medicineSms } from "@/lib/agent/reminders";
import type { PlanFields } from "@/lib/ai/schemas";

const PHONE = "+919800000001";
beforeEach(() => {
  __resetSmsBackupMemory();
  sent.length = 0;
});

describe("SMS backup for WhatsApp reminders", () => {
  it("delivered on WhatsApp: no SMS", async () => {
    await trackForBackup("wamid.1", PHONE, "sms", 0);
    await onWhatsAppStatus("wamid.1", "delivered", "r");
    expect(await sweepUndelivered("r", SMS_BACKUP_AFTER_MS + 1)).toBe(0);
    expect(sent).toEqual([]);
  });
  it("not delivered after 2 hours: SMS once, never twice", async () => {
    await trackForBackup("wamid.2", PHONE, "आज की दवा", 0);
    expect(await sweepUndelivered("r", SMS_BACKUP_AFTER_MS - 1)).toBe(0);
    expect(await sweepUndelivered("r", SMS_BACKUP_AFTER_MS)).toBe(1);
    expect(await sweepUndelivered("r", SMS_BACKUP_AFTER_MS + 5)).toBe(0);
    expect(sent).toEqual([{ to: PHONE, text: "आज की दवा" }]);
  });
  it("Meta reports failed: SMS at once", async () => {
    await trackForBackup("wamid.3", PHONE, "sms now", 0);
    await onWhatsAppStatus("wamid.3", "failed", "r");
    expect(sent).toHaveLength(1);
    expect(await sweepUndelivered("r", SMS_BACKUP_AFTER_MS + 1)).toBe(0);
  });
});

describe("medicineSms", () => {
  const plan: PlanFields = {
    procedure: "other",
    dischargeDate: null,
    medicines: [{ name: "Paracetamol", dose: "500 mg", frequency: "1-0-1", days: 3 }],
    woundCare: [],
    warningSigns: [],
    activity: [],
    followUpDate: null,
    followUpWith: null,
    notes: null,
    uncertain: [],
  };
  it("is short, native, how-many not strength", () => {
    const s = medicineSms(plan, "hi-IN", 1)!;
    expect(s).toBe("आज की दवा - सुबह: Paracetamol 1 गोली; रात: Paracetamol 1 गोली. तकलीफ़ हो तो 108");
    expect(s).not.toContain("500");
    expect(medicineSms(plan, "hi-IN", 4)).toBeNull(); // course over
  });
});
