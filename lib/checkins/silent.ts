import type { CareType } from "@/lib/agent/care";

// "Silent patient": a high-risk family that stopped answering. Zero replies
// means zero alerts, yet a dengue or post-op patient may be too sick to reply.
// Scoped to the first days at home and the riskiest illnesses so it stays
// inside the nurse's alert budget. Pure; the dashboard feeds it.

export const SILENT_CARE: ReadonlySet<CareType> = new Set(["dengue", "surgery", "c-section", "pregnancy", "fracture"]);
export const SILENT_MAX_DAY = 4; // check-ins of days 1-3, plus the 24 h wait
export const SILENT_AFTER_MS = 24 * 3600_000;

export type SentCheckin = { day: number; sentAt: string; completedAt: string | null };

/** The unanswered check-in day that makes this patient "silent", or null. */
export function silentDay(care: CareType, dayAtHome: number, checkins: readonly SentCheckin[], now: number, afterMs = SILENT_AFTER_MS): number | null {
  if (!SILENT_CARE.has(care) || dayAtHome > SILENT_MAX_DAY) return null;
  const last = [...checkins].sort((a, b) => b.day - a.day)[0];
  if (!last || last.completedAt || last.day > 3) return null;
  return now - Date.parse(last.sentAt) >= afterMs ? last.day : null;
}
