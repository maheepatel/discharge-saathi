// Pure flag logic: ordering and escalation timing. Unit-tested.

type FlagLike = { level: "red" | "amber"; created_at: string; called_at: string | null; escalated_at: string | null };

/** Red first, then the one waiting longest. */
export function sortFlags<T extends FlagLike>(flags: readonly T[]): T[] {
  return [...flags].sort((a, b) => {
    if (a.level !== b.level) return a.level === "red" ? -1 : 1;
    return Date.parse(a.created_at) - Date.parse(b.created_at);
  });
}

/** Red flags nobody called within the window and not yet escalated (T14). */
export function overdueForEscalation<T extends FlagLike>(flags: readonly T[], now: number, afterMs: number): T[] {
  return flags.filter(
    (x) => x.level === "red" && x.called_at === null && x.escalated_at === null && now - Date.parse(x.created_at) >= afterMs,
  );
}

export function minutesWaiting(createdAt: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(createdAt)) / 60_000));
}

type CallLike = FlagLike & { call_stage?: number; acknowledged_at?: string | null };

/**
 * Which phone call a red flag needs now: 1 = ring the on-call nurse, 2 = ring
 * the doctor, null = none. Only while nobody pressed Mark called or 1 on a call.
 * One stage per sweep, so the nurse is always rung before the doctor.
 */
export function callStageDue(f: CallLike, now: number, nurseMs: number, doctorMs: number): 1 | 2 | null {
  if (f.level !== "red" || f.called_at !== null || f.acknowledged_at) return null;
  const age = now - Date.parse(f.created_at);
  const stage = f.call_stage ?? 0;
  if (stage === 0 && age >= nurseMs) return 1;
  if (stage === 1 && age >= doctorMs) return 2;
  return null;
}
