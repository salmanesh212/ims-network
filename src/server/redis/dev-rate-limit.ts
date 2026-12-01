import "server-only";
import { createPreviewLimiter, type PreviewLimitKind } from "./preview-rate-limit-core";
import { createMemoryIncrement, developmentRateLimitAllowed } from "./dev-rate-limit-core";
import type { PreviewIncrement } from "./preview-rate-limit-core";

// Kept on globalThis so counters survive Next.js hot reloads in `next dev`.
const store = globalThis as typeof globalThis & { __imsDevRateLimit?: PreviewIncrement };

/** In-memory limiter for local development; null everywhere else. */
export function developmentLimiter(kind: PreviewLimitKind) {
  if (!developmentRateLimitAllowed(process.env)) return null;
  store.__imsDevRateLimit ??= createMemoryIncrement();
  return createPreviewLimiter(kind, store.__imsDevRateLimit);
}
