import { describe, expect, it } from "vitest";
import type { PlanFields } from "@/lib/ai/schemas";
import { courseEndIso, friendlyDate, medicineChart, slotMedicines, spokenPlan } from "@/lib/text/medicine-chart";
import { doseButtons, doseReminderSms, doseReminderText, doseTemplateParams, parseDoseTap, slotForIstHour, istNow } from "@/lib/agent/dose-reminders";
import { speakable } from "@/lib/agent/messages";

const plan: PlanFields = {
  procedure: "other",
  dischargeDate: "2026-12-12",
  medicines: [
    { name: "Paracetamol", dose: "650 mg", frequency: "twice a day after food", days: 3 },
    { name: "Pantoprazole", dose: "40 mg", frequency: "once daily before food", days: 5 },
    { name: "Cetirizine", dose: "10 mg", frequency: "at night", days: 3 },
    { name: "Ibuprofen", dose: "400 mg", frequency: "SOS", days: null },
  ],
  woundCare: [],
  warningSigns: ["Breathing difficulty"],
  activity: [],
  followUpDate: "2026-12-16",
  followUpWith: "Dr Rao",
  notes: null,
  uncertain: [],
};

describe("medicine chart (AHRQ medicine-list layout)", () => {
  it("writes the amount against each time of day, with no emoji or dose codes", () => {
    const c = medicineChart(plan, "hi-IN", "Sunrise Hospital", plan.dischargeDate);
    expect(c).toContain("*1. Paracetamol*\nसुबह: 1 गोली\nदोपहर: नहीं\nरात: 1 गोली");
    expect(c).toContain("_खाने के बाद, 15 दिसंबर तक लेनी है_");
    expect(c).toContain("ज़रूरत हो तभी: 1 गोली");
    expect(c).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|1-0-1|\d+ दिन/u);
    expect(c).not.toContain("650");
  });
  it("shows the last date, not the number of days", () => {
    expect(courseEndIso("2026-12-12", 3)).toBe("2026-12-15");
    expect(courseEndIso(null, 3)).toBeNull();
    expect(friendlyDate("2026-12-15", "en-IN")).toBe("15 December");
  });
});

describe("spoken plan", () => {
  it("groups by time of day and reads naturally", () => {
    const s = spokenPlan(plan, "en-IN", "Sunrise Hospital", plan.dischargeDate);
    expect(s).toContain("Morning: Paracetamol, 1 tablet, after food; and Pantoprazole, 1 tablet, before food.");
    expect(s).toContain("Night: Paracetamol, 1 tablet, after food; and Cetirizine, 1 tablet.");
    expect(s).toContain("Ibuprofen, 1 tablet, only when needed.");
    expect(s).not.toMatch(/[*_/|]/);
  });
});

describe("speakable", () => {
  it("reads a slash as the word for 'or' in each language", () => {
    expect(speakable("बुखार है? *हाँ / नहीं*", "hi-IN")).toBe("बुखार है? हाँ या नहीं");
    expect(speakable("Yes / No", "en-IN")).toBe("Yes or No");
    expect(speakable("ஆம் / இல்லை", "ta-IN")).toBe("ஆம் அல்லது இல்லை");
    expect(speakable("ಹೌದು/ಇಲ್ಲ", "kn-IN")).toBe("ಹೌದು ಅಥವಾ ಇಲ್ಲ");
  });
  it("says ranges as words and drops bullets and rules", () => {
    expect(speakable("दर्द? *0 से 10*\n━━━\n• ठीक", "hi-IN")).toBe("दर्द? 0 से 10, ठीक");
    expect(speakable("Pain 0-10", "en-IN")).toBe("Pain 0 to 10");
  });
});

describe("per-time reminders", () => {
  it("lists only that time's tablets while each course runs", () => {
    expect(slotMedicines(plan, 1, "morning", "en-IN").map((m) => m.name)).toEqual(["Paracetamol", "Pantoprazole"]);
    expect(slotMedicines(plan, 1, "night", "en-IN").map((m) => m.name)).toEqual(["Paracetamol", "Cetirizine"]);
    expect(slotMedicines(plan, 4, "morning", "en-IN").map((m) => m.name)).toEqual(["Pantoprazole"]);
    expect(slotMedicines(plan, 6, "morning", "en-IN")).toEqual([]);
    expect(slotMedicines(plan, 0, "morning", "en-IN")).toEqual([]);
  });
  it("builds text, SMS, template params and buttons", () => {
    const items = slotMedicines(plan, 1, "morning", "hi-IN");
    expect(doseReminderText("hi-IN", "morning", items)).toContain("1. Paracetamol: 1 गोली (खाने के बाद)");
    expect(doseReminderSms("hi-IN", "morning", items)).toBe("सुबह की दवा: Paracetamol 1 गोली, Pantoprazole 1 गोली. तकलीफ़ हो तो 108");
    expect(doseTemplateParams("en-IN", "morning", items)[1]).not.toContain("\n");
    const id = "11111111-2222-4333-8444-555555555555";
    const [t, m] = doseButtons("en-IN", id);
    expect(parseDoseTap(t!.id)).toEqual({ reminderId: id, answer: "taken" });
    expect(parseDoseTap(m!.id)).toEqual({ reminderId: id, answer: "missed" });
    expect(parseDoseTap("taken")).toBeNull();
  });
  it("picks the dose time from the Indian clock", () => {
    expect(slotForIstHour(8)).toBe("morning");
    expect(slotForIstHour(13)).toBe("afternoon");
    expect(slotForIstHour(20)).toBe("night");
    expect(istNow(Date.parse("2026-12-12T20:00:00Z"))).toEqual({ date: "2026-12-13", hour: 1 });
  });
});

describe("frequencies that are not daily", () => {
  it("never turns a weekly or alternate-day medicine into a daily dose", async () => {
    const { doseCode } = await import("@/lib/text/dose-code");
    expect(doseCode("once weekly").code).toBeNull();
    expect(doseCode("once a week on Sunday").code).toBeNull();
    expect(doseCode("alternate days").code).toBeNull();
    expect(doseCode("single dose stat").code).toBeNull();
  });
  it("maps hour intervals to times of day", async () => {
    const { doseCode } = await import("@/lib/text/dose-code");
    expect(doseCode("every 8 hours").code).toBe("1-1-1");
    expect(doseCode("every 12 hours after food")).toEqual({ code: "1-0-1", food: "After food" });
    expect(doseCode("every 6 hours").code).toBe("1-1-1-1");
  });
});

describe("family medicine questions", () => {
  const fields = {
    procedure: "other", dischargeDate: "2026-12-10", woundCare: [], warningSigns: [], activity: [], followUpDate: null, followUpWith: null, notes: null, uncertain: [],
    medicines: [
      { name: "Paracetamol", dose: "500 mg", frequency: "twice a day after food", days: 5 },
      { name: "Pantoprazole", dose: "40 mg", frequency: "once a day before breakfast", days: 5 },
    ],
  } as never;
  it("answers a named medicine from the plan only", async () => {
    const { medicineQuestion, medicineAnswer } = await import("@/lib/text/medicine-chart");
    const q = medicineQuestion("paracetamol kab leni hai", fields);
    expect(q).toEqual([0]);
    const a = medicineAnswer(fields, "hi-IN", "2026-12-10", q!);
    expect(a.text).toContain("*Paracetamol*");
    expect(a.text).not.toContain("Pantoprazole");
    expect(a.spoken).toContain("खाने के बाद");
  });
  it("gives the whole list for a general medicine question", async () => {
    const { medicineQuestion } = await import("@/lib/text/medicine-chart");
    expect(medicineQuestion("दवा कब लेनी है?", fields)).toEqual([0, 1]);
  });
  it("ignores messages that are not medicine questions", async () => {
    const { medicineQuestion } = await import("@/lib/text/medicine-chart");
    expect(medicineQuestion("sab theek hai", fields)).toBeNull();
    expect(medicineQuestion("doctor se milna hai kal", fields)).toBeNull();
  });
});
