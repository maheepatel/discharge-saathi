import type { PlanFields } from "@/lib/ai/schemas";
import { careTypeOf, type CareType } from "@/lib/agent/care";
import { MAX_CHECKIN_DAY } from "@/lib/checkins/schedule";
import { TIMING } from "@/lib/config/constants";
import { doseCode } from "@/lib/text/dose-code";

// Which days a patient is asked "how are you?", from the APPROVED plan.
//
// - Wounds (surgery, C-section, fracture) and pregnancy: days 3, 6, 9, 12, 15.
//   Wound infections show up over two weeks (research E2b: 97% caught).
// - Everything else (viral fever, cold and cough, dengue, general): the day
//   after the medicine course ends, and 3 days after that. A 3-day viral
//   fever course is asked on day 4 ("is the fever gone?") and day 7.
//
// Medicines are reminded DAILY regardless, for as long as each course runs
// (lib/agent/reminders.ts). This only decides the check-in questions.

const WOUND_OR_LONG: ReadonlySet<CareType> = new Set(["surgery", "c-section", "fracture", "pregnancy"]);
const DEFAULT_COURSE_DAYS = 3;

/** The longest course in days, ignoring "only when needed" medicines. Null when no course has a length. */
export function courseDays(fields: PlanFields | null): number | null {
  const lengths = (fields?.medicines ?? [])
    .filter((m) => m.days && doseCode(m.frequency).code !== "SOS")
    .map((m) => m.days as number);
  return lengths.length ? Math.max(...lengths) : null;
}

export function checkinDaysFor(care: CareType, fields: PlanFields | null): number[] {
  if (WOUND_OR_LONG.has(care)) return [...TIMING.checkinDays];
  const course = Math.min(courseDays(fields) ?? DEFAULT_COURSE_DAYS, MAX_CHECKIN_DAY - 3);
  return [course + 1, course + 4];
}

/** The schedule for one patient, from their procedure and approved plan. */
export function scheduleFor(procedure: string, fields: PlanFields | null, rawText?: string | null): number[] {
  return checkinDaysFor(careTypeOf(procedure, fields, rawText), fields);
}
