import type { Level } from "@/lib/triage/types";

// Recovery wave for the patient page: each answered check-in moves the line.
// Good day (green) = step up, okay/watch day (amber) = flat, bad day (red) =
// step down. It summarises the family's own answers and the clinician rules;
// it is not a clinical score and never fills a missing day.

export type WavePoint = { day: number; value: number; level: Level | "start" };

const STEP: Record<Level, number> = { green: 1, amber: 0, red: -1 };

export function recoveryWave(checkins: ReadonlyArray<{ day: number; level: Level | null; completedAt: string | null }>): WavePoint[] {
  const points: WavePoint[] = [{ day: 0, value: 0, level: "start" }];
  let value = 0;
  for (const c of [...checkins].sort((a, b) => a.day - b.day)) {
    if (!c.completedAt || !c.level) continue;
    value += STEP[c.level];
    points.push({ day: c.day, value, level: c.level });
  }
  return points;
}

export type Stage = { label: string; index: number };
export const STAGES = ["Just home", "Settling in", "Healing", "Follow-up due", "Follow-up done"] as const;

/** Where the patient is in the follow-up period, by days since discharge. */
export function recoveryStage(daySince: number, lastDay: number): Stage {
  const end = Math.max(lastDay, 1);
  const index = daySince <= 2 ? 0 : daySince < end / 2 ? 1 : daySince < end ? 2 : daySince <= end + 2 ? 3 : 4;
  return { label: STAGES[index]!, index };
}

export function trendWord(points: readonly WavePoint[]): "improving" | "steady" | "worse" | "no answers yet" {
  if (points.length < 2) return "no answers yet";
  const last = points.at(-1)!.level;
  if (last === "red") return "worse";
  if (last === "green") return "improving";
  return "steady";
}
