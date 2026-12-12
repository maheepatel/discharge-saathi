import { TIMING } from "@/lib/config/constants";
import type { PatientStatus } from "@/lib/db/types";

// When check-ins are due. Pure: dates are IST calendar days (the ward's day).

// Any day 1-30 after discharge. Which days a patient gets comes from their
// plan (lib/checkins/plan-schedule.ts); TIMING.checkinDays is the wound-care default.
export type CheckinDay = number;
export const MAX_CHECKIN_DAY = 30;
const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export function daysSinceDischarge(dischargeDate: string, now: number): number {
  const istToday = Math.floor((now + IST_MS) / DAY_MS);
  const discharge = Math.floor(Date.parse(`${dischargeDate}T00:00:00Z`) / DAY_MS);
  return Math.max(0, istToday - discharge);
}

/** The latest scheduled day that has arrived and wasn't sent, or null. */
export function dueCheckinDay(
  dischargeDate: string,
  now: number,
  sent: readonly number[],
  days: readonly number[] = TIMING.checkinDays,
): CheckinDay | null {
  const day = daysSinceDischarge(dischargeDate, now);
  const arrived = days.filter((d) => d <= day);
  const latest = arrived.at(-1);
  if (latest === undefined || sent.includes(latest)) return null;
  return latest;
}

export function canTriggerCheckin(
  status: PatientStatus,
  day: CheckinDay,
  sent: readonly number[],
): { ok: true } | { ok: false; reason: string } {
  if (status === "draft") return { ok: false, reason: "Approve the plan first." };
  if (status === "closed") return { ok: false, reason: "This patient's follow-up is closed." };
  if (sent.includes(day)) return { ok: false, reason: `The day ${day} check-in was already sent.` };
  return { ok: true };
}
