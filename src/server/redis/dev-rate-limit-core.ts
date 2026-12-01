import type { PreviewIncrement } from "./preview-rate-limit-core";

export type DevelopmentLimitEnv = Readonly<Record<string, string | undefined>>;

/**
 * Local development only. Never on Vercel (any environment) and never in a
 * production or test build. Requires an explicit opt-in flag so a stray
 * `next dev` cannot silently change limiter behaviour.
 */
export function developmentRateLimitAllowed(env: DevelopmentLimitEnv): boolean {
  return env.NODE_ENV === "development" &&
    !env.VERCEL_ENV &&
    !env.VERCEL &&
    env.IMS_DEV_MEMORY_RATE_LIMIT === "true";
}

type Window = { hits: number; resetAt: number };

/**
 * Process-local fixed-window counter with the same contract as the Preview
 * PostgreSQL limiter: returns true when the hit is allowed. Bounded in size.
 */
export function createMemoryIncrement(
  now: () => number = Date.now,
  maxKeys = 10_000,
): PreviewIncrement {
  const windows = new Map<string, Window>();
  return async (key, limit, seconds) => {
    const current = now();
    const existing = windows.get(key);
    if (!existing || existing.resetAt <= current) {
      if (!existing && windows.size >= maxKeys) {
        for (const [k, w] of windows) if (w.resetAt <= current) windows.delete(k);
        if (windows.size >= maxKeys) return false;
      }
      windows.set(key, { hits: 1, resetAt: current + seconds * 1000 });
      return true;
    }
    if (existing.hits >= limit) return false;
    existing.hits += 1;
    return true;
  };
}
