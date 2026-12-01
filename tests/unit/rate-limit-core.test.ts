import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { evaluateRateLimit, type RateLimitBackend } from "../../src/server/redis/rate-limit-core";

const backend = (result: Awaited<ReturnType<RateLimitBackend["limit"]>> | Error): RateLimitBackend => ({
  async limit() { if (result instanceof Error) throw result; return result; },
});

describe("evaluateRateLimit", () => {
  it("applies the failure policy when no backend exists", async () => {
    assert.deepEqual(await evaluateRateLimit(null, "id", "deny"), { allowed: false, reason: "unavailable", retryAfterSeconds: null });
    assert.equal((await evaluateRateLimit(null, "id", "allow")).allowed, true);
  });

  it("treats a backend timeout as unavailable, never as allowed", async () => {
    const decision = await evaluateRateLimit(backend({ success: true, reset: 0, reason: "timeout" }), "id", "deny");
    assert.equal(decision.allowed, false);
    assert.equal(decision.reason, "unavailable");
  });

  it("treats a backend error as unavailable", async () => {
    assert.equal((await evaluateRateLimit(backend(new Error("down")), "id", "deny")).allowed, false);
  });

  it("returns a bounded retry-after when limited", async () => {
    const decision = await evaluateRateLimit(backend({ success: false, reset: 31_000 }), "id", "deny", 1_000);
    assert.deepEqual(decision, { allowed: false, reason: "limited", retryAfterSeconds: 30 });
  });

  it("rejects invalid identifiers", async () => {
    await assert.rejects(() => evaluateRateLimit(null, "", "allow"));
    await assert.rejects(() => evaluateRateLimit(null, "x".repeat(257), "allow"));
  });
});
