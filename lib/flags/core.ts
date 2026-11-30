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
