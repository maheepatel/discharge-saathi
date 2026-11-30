import { HttpError } from "@/lib/http/errors";

// Fixed-window rate limiter kept in process memory.
// Good enough for one Vercel instance during the hackathon; a multi-instance
// deploy needs a shared store (Upstash or a Postgres table). See LAUNCH.md #3.

export type RateLimitOptions = { limit: number; windowMs: number };
export type RateLimitResult = { ok: boolean; remaining: number; retryAfterMs: number };

export function createRateLimiter({ maxKeys = 10_000 }: { maxKeys?: number } = {}) {
  const windows = new Map<string, { start: number; count: number }>();

  function check(key: string, { limit, windowMs }: RateLimitOptions, now = Date.now()): RateLimitResult {
    let w = windows.get(key);
    if (!w || now - w.start >= windowMs) {
      w = { start: now, count: 0 };
      windows.delete(key);
      windows.set(key, w);
      // Oldest keys come first in a Map; drop them when over capacity.
      while (windows.size > maxKeys) {
        const oldest = windows.keys().next().value;
        if (oldest === undefined) break;
        windows.delete(oldest);
      }
    }
    if (w.count >= limit) {
      return { ok: false, remaining: 0, retryAfterMs: w.start + windowMs - now };
    }
    w.count += 1;
    return { ok: true, remaining: limit - w.count, retryAfterMs: 0 };
  }

  function enforce(key: string, opts: RateLimitOptions, now = Date.now()): void {
    const r = check(key, opts, now);
    if (!r.ok) {
      throw new HttpError(429, "Too many requests. Please wait and try again.", undefined, {
        "retry-after": String(Math.ceil(r.retryAfterMs / 1000)),
      });
    }
  }

  return { check, enforce, size: () => windows.size };
}

// One shared limiter per server process.
const shared = createRateLimiter();

export const RATE_LIMITS = {
  login: { limit: 10, windowMs: 60_000 },
  ai: { limit: 20, windowMs: 60_000 },
  upload: { limit: 20, windowMs: 60_000 },
  webhook: { limit: 300, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitOptions>;

export function rateLimit(bucket: keyof typeof RATE_LIMITS, key: string): void {
  shared.enforce(`${bucket}:${key}`, RATE_LIMITS[bucket]);
}
