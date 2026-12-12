import { describe, expect, it } from "vitest";
import { appointmentIntent, appointmentReminder, freeSlots, isOpdSlot, istInstant, parseApptTap, parsePreferred, slotLabel } from "@/lib/appointments/slots";

// Saturday 12 Dec 2026, 09:00 IST.
const NOW = Date.parse("2026-12-12T03:30:00Z");

describe("free OPD slots", () => {
  it("starts an hour from now, inside OPD hours, skipping taken ones", () => {
    const taken = [istInstant("2026-12-12", 10 * 60 + 30).toISOString()];
    const s = freeSlots({ now: NOW, taken, count: 3 });
    expect(s).toEqual([
      istInstant("2026-12-12", 10 * 60).toISOString(),
      istInstant("2026-12-12", 10 * 60 + 15).toISOString(),
      istInstant("2026-12-12", 10 * 60 + 45).toISOString(),
    ]);
  });
  it("skips Sunday and honours the asked day and evening", () => {
    const s = freeSlots({ now: NOW, taken: [], count: 1, preferredDate: "2026-12-13", part: "evening" });
    expect(s[0]).toBe(istInstant("2026-12-14", 10 * 60).toISOString()); // Sunday closed → Monday first slot
    const e = freeSlots({ now: NOW, taken: [], count: 1, preferredDate: "2026-12-14", part: "evening" });
    expect(e[0]).toBe(istInstant("2026-12-14", 17 * 60).toISOString());
  });
  it("never trusts a tapped time that is not a real slot", () => {
    expect(isOpdSlot(istInstant("2026-12-14", 17 * 60).toISOString(), NOW)).toBe(true);
    expect(isOpdSlot(istInstant("2026-12-14", 14 * 60).toISOString(), NOW)).toBe(false); // lunch
    expect(isOpdSlot(istInstant("2026-12-13", 10 * 60).toISOString(), NOW)).toBe(false); // Sunday
    expect(isOpdSlot(istInstant("2026-12-11", 10 * 60).toISOString(), NOW)).toBe(false); // past
    expect(parseApptTap(`appt|${istInstant("2026-12-14", 17 * 60).toISOString()}`)).toBe("2026-12-14T11:30:00.000Z");
    expect(parseApptTap("appt|tomorrow")).toBeNull();
  });
});

describe("what the family asked", () => {
  it("spots booking and cancelling in four languages", () => {
    expect(appointmentIntent("doctor se milna hai kal subah")).toBe("book");
    expect(appointmentIntent("मुझे डॉक्टर से मिलना है")).toBe("book");
    expect(appointmentIntent("book appointment")).toBe("book");
    expect(appointmentIntent("அப்பாயிண்ட்மெண்ட் வேண்டும்")).toBe("book");
    expect(appointmentIntent("appointment cancel karna hai")).toBe("cancel");
    expect(appointmentIntent("बुखार है, दर्द 6")).toBeNull();
  });
  it("reads tomorrow / day after and the part of the day", () => {
    expect(parsePreferred("kal subah", NOW)).toEqual({ date: "2026-12-13", part: "morning" });
    expect(parsePreferred("परसों शाम को", NOW)).toEqual({ date: "2026-12-14", part: "evening" });
    expect(parsePreferred("any time", NOW)).toEqual({ date: null, part: null });
  });
  it("labels fit a WhatsApp list row and reminders fire the day before", () => {
    expect(slotLabel(istInstant("2026-12-14", 17 * 60).toISOString(), "en-IN").length).toBeLessThanOrEqual(24);
    expect(appointmentReminder(istInstant("2026-12-13", 10 * 60).toISOString(), "en-IN", NOW)).toContain("Doctor visit tomorrow");
    expect(appointmentReminder(istInstant("2026-12-14", 10 * 60).toISOString(), "en-IN", NOW)).toBeNull();
  });
});

describe("booking with symptoms", () => {
  it("spots symptom words so the check-in rules still run", async () => {
    const { mentionsSymptoms } = await import("@/lib/appointments/slots");
    expect(mentionsSymptoms("bukhar hai, doctor se milna hai kal")).toBe(true);
    expect(mentionsSymptoms("मुझे कल डॉक्टर से मिलना है")).toBe(false);
  });
});

describe("hospital OPD hours from settings", () => {
  it("uses saved hours and falls back on bad values", async () => {
    const { opdFromSettings, freeSlots, isOpdSlot, OPD_HOURS } = await import("@/lib/appointments/slots");
    const h = opdFromSettings({ opd: { days: [0], sessions: [{ from: 9 * 60, to: 10 * 60 }], slotMinutes: 30 } });
    expect(h.days).toEqual([0]);
    expect(h.slotMinutes).toBe(30);
    expect(opdFromSettings({ opd: { days: [9], sessions: [{ from: 600, to: 500 }], slotMinutes: 7 } })).toMatchObject({ days: OPD_HOURS.days, sessions: OPD_HOURS.sessions, slotMinutes: 15 });
    const now = Date.parse("2026-12-12T00:00:00Z"); // Saturday
    const slots = freeSlots({ now, taken: [], count: 3, hours: h });
    expect(slots.slice(0, 2)).toEqual(["2026-12-13T03:30:00.000Z", "2026-12-13T04:00:00.000Z"]); // Sunday 9:00, 9:30 IST, then next Sunday
    expect(isOpdSlot(slots[0]!, now, h)).toBe(true);
    expect(isOpdSlot(slots[0]!, now)).toBe(false); // default hours: Sunday closed
  });
});
