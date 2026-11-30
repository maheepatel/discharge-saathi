// Per-hospital daily cap on model calls (AI_DAILY_CALL_LIMIT), counted per IST
// calendar day. In process memory: one instance for the hackathon. The
// Anthropic console spend limit is the hard backstop.

function istDay(now: Date): string {
  return new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function createQuota(limit: number) {
  const counts = new Map<string, number>();
  return {
    take(hospitalId: string, now = new Date()): boolean {
      const key = `${hospitalId}:${istDay(now)}`;
      const used = counts.get(key) ?? 0;
      if (used >= limit) return false;
      counts.set(key, used + 1);
      if (counts.size > 5_000) counts.clear(); // stale days; cheap reset
      return true;
    },
  };
}
