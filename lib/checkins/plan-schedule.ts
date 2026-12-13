import type { PlanFields } from "@/lib/ai/schemas";
import { careTypeOf, type CareType } from "@/lib/agent/care";
import { MAX_CHECKIN_DAY } from "@/lib/checkins/schedule";
import { doseCode } from "@/lib/text/dose-code";

// Which days a patient is asked "how are you?", from the APPROVED plan.
// The illness decides it, because each one is dangerous at a different time:
//
// - Dengue: days 1, 2, 3, 5, 7. The critical phase (leak, bleeding, platelet
//   fall) comes 24-48 h around the fever going down, so the first days are daily.
// - Fracture: days 1, 2, 3, 6, 9, 14. Swelling that cuts off blood supply
//   (compartment syndrome) shows in 6-48 h; the wound needs two weeks.
// - Surgery and C-section: days 1, 3, 6, 9, 12, 15. Day 1 for bleeding and pain;
//   then every 3 days, which caught 97% of simulated wound infections (E2b).
// - Pregnancy (sent home before delivery): days 1, 3, 7, 14.
// - Heart and diabetes: days 2, 5, 9, 14 (long courses; sugar and swelling drift).
// - Stomach infection (gastro): days 1, 2, 4. Dehydration is quick, recovery too.
// - Short illnesses (viral fever, cold and cough, general): fewer questions. The
//   day after the medicine course ends, and 3 days after that (3-day course →
//   days 4 and 7).
//
// Medicines are reminded DAILY regardless, for as long as each course runs
// (lib/agent/reminders.ts). This only decides the check-in questions.

const FIXED: Partial<Record<CareType, readonly number[]>> = {
  dengue: [1, 2, 3, 5, 7],
  fracture: [1, 2, 3, 6, 9, 14],
  surgery: [1, 3, 6, 9, 12, 15],
  "c-section": [1, 3, 6, 9, 12, 15],
  pregnancy: [1, 3, 7, 14],
  heart: [2, 5, 9, 14],
  diabetes: [2, 5, 9, 14],
  gastro: [1, 2, 4],
};
const DEFAULT_COURSE_DAYS = 3;

/** Why this schedule, in one line for staff screens. */
export const SCHEDULE_REASON: Partial<Record<CareType, string>> = {
  dengue: "Daily in the first 3 days: dengue turns dangerous 24-48 h after the fever falls.",
  fracture: "Daily in the first 3 days for swelling and numbness, then wound checks.",
  surgery: "Day 1 for bleeding and pain, then every 3 days for wound infection.",
  "c-section": "Day 1 for bleeding and pain, then every 3 days for wound infection.",
  pregnancy: "Baby movement, bleeding and BP checks in the first two weeks.",
  heart: "Chest pain, breathing and swelling while the new medicines settle.",
  diabetes: "Sugar highs and lows while the new doses settle.",
  gastro: "Dehydration shows quickly, so days 1 and 2.",
};

/** The longest course in days, ignoring "only when needed" medicines. Null when no course has a length. */
export function courseDays(fields: PlanFields | null): number | null {
  const lengths = (fields?.medicines ?? [])
    .filter((m) => m.days && doseCode(m.frequency).code !== "SOS")
    .map((m) => m.days as number);
  return lengths.length ? Math.max(...lengths) : null;
}

export function checkinDaysFor(care: CareType, fields: PlanFields | null): number[] {
  const fixed = FIXED[care];
  if (fixed) return [...fixed];
  const course = Math.min(courseDays(fields) ?? DEFAULT_COURSE_DAYS, MAX_CHECKIN_DAY - 3);
  return [course + 1, course + 4];
}

/** The schedule for one patient, from their procedure and approved plan. */
export function scheduleFor(procedure: string, fields: PlanFields | null, rawText?: string | null): number[] {
  return checkinDaysFor(careTypeOf(procedure, fields, rawText), fields);
}
