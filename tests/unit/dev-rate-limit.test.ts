import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createMemoryIncrement, developmentRateLimitAllowed } from "../../src/server/redis/dev-rate-limit-core";

describe("developmentRateLimitAllowed", () => {
  const base = { NODE_ENV: "development", IMS_DEV_MEMORY_RATE_LIMIT: "true" };

  it("allows only local next dev with the explicit flag", () => {
    assert.equal(developmentRateLimitAllowed(base), true);
  });

  it("refuses without the flag", () => {
    assert.equal(developmentRateLimitAllowed({ NODE_ENV: "development" }), false);
    assert.equal(developmentRateLimitAllowed({ ...base, IMS_DEV_MEMORY_RATE_LIMIT: "1" }), false);
  });

  it("refuses production and test builds", () => {
    assert.equal(developmentRateLimitAllowed({ ...base, NODE_ENV: "production" }), false);
    assert.equal(developmentRateLimitAllowed({ ...base, NODE_ENV: "test" }), false);
  });

  it("refuses any Vercel environment", () => {
    for (const VERCEL_ENV of ["production", "preview", "development"]) {
      assert.equal(developmentRateLimitAllowed({ ...base, VERCEL_ENV }), false);
    }
    assert.equal(developmentRateLimitAllowed({ ...base, VERCEL: "1" }), false);
  });
});

describe("createMemoryIncrement", () => {
  it("allows up to the limit within a window, then refuses", async () => {
    const increment = createMemoryIncrement(() => 1_000);
    for (let i = 0; i < 3; i++) assert.equal(await increment("k", 3, 60), true);
    assert.equal(await increment("k", 3, 60), false);
  });

  it("keeps keys independent", async () => {
    const increment = createMemoryIncrement(() => 1_000);
    assert.equal(await increment("a", 1, 60), true);
    assert.equal(await increment("a", 1, 60), false);
    assert.equal(await increment("b", 1, 60), true);
  });

  it("resets after the window expires", async () => {
    let now = 1_000;
    const increment = createMemoryIncrement(() => now);
    assert.equal(await increment("k", 1, 60), true);
    assert.equal(await increment("k", 1, 60), false);
    now += 60_000;
    assert.equal(await increment("k", 1, 60), true);
  });

  it("fails closed when the key table is full of live windows", async () => {
    const increment = createMemoryIncrement(() => 1_000, 2);
    assert.equal(await increment("a", 5, 60), true);
    assert.equal(await increment("b", 5, 60), true);
    assert.equal(await increment("c", 5, 60), false);
  });
});
