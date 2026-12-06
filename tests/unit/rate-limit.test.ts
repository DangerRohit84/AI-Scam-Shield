import { describe, expect, it } from "vitest";

import {
  MAX_BUCKETS,
  clientKeyFromRequest,
  createRateLimiter,
  hashClientKey,
} from "../../src/server/security/rate-limit";

const CONFIG = {
  windowMs: 60_000,
  analyzeMax: 20,
  aiMax: 5,
};

describe("rate limiter", () => {
  it("allowsBurstThenLimitsWithRetryAfter", () => {
    let now = 0;
    const limiter = createRateLimiter(CONFIG, () => now);

    for (let index = 0; index < 5; index += 1) {
      expect(limiter.check("client-a", "analyze")).toEqual({ ok: true, value: undefined });
      now += 1;
    }

    const limited = limiter.check("client-a", "analyze");
    expect(limited.ok).toBe(false);
    if (!limited.ok) {
      expect(limited.error.retryAfterSeconds).toBe(3);
    }

    now += 3_000;
    expect(limiter.check("client-a", "analyze")).toEqual({ ok: true, value: undefined });
  });

  it("keepsAnalyzeAndAiBucketsIndependent", () => {
    const now = 0;
    const limiter = createRateLimiter(CONFIG, () => now);

    expect(limiter.check("client-a", "ai")).toEqual({ ok: true, value: undefined });
    expect(limiter.check("client-a", "ai")).toEqual({ ok: true, value: undefined });
    const aiLimited = limiter.check("client-a", "ai");
    expect(aiLimited.ok).toBe(false);
    if (!aiLimited.ok) {
      expect(aiLimited.error.retryAfterSeconds).toBe(12);
    }

    expect(limiter.check("client-a", "analyze")).toEqual({ ok: true, value: undefined });
    expect(limiter.check("client-b", "ai")).toEqual({ ok: true, value: undefined });
    expect(limiter.size()).toBe(3);
  });

  it("boundsAllowedUniqueKeysWithDeterministicEviction", () => {
    const limiter = createRateLimiter(
      { windowMs: 60_000, analyzeMax: 1_000, aiMax: 1_000 },
      () => 0,
    );

    for (let index = 0; index < MAX_BUCKETS + 25; index += 1) {
      expect(limiter.check(`client-${index}`, "analyze").ok).toBe(true);
    }

    expect(limiter.size()).toBe(MAX_BUCKETS);

    // Re-checking a recently inserted key still works after eviction pressure.
    expect(
      limiter.check(`client-${MAX_BUCKETS + 24}`, "analyze").ok,
    ).toBe(true);
    expect(limiter.size()).toBeLessThanOrEqual(MAX_BUCKETS);
  });

  it("hashesClientKeysAndNeverUsesTheRawForwardedValue", () => {
    const salt = "test-salt";
    const hashed = hashClientKey("198.51.100.7", salt);

    expect(hashed).toMatch(/^[0-9a-f]{64}$/u);
    expect(hashed).not.toContain("198.51.100.7");

    const request = new Request("https://shield.example/api/analyze", {
      headers: {
        "x-forwarded-for": "198.51.100.7, 10.0.0.1",
      },
    });
    const key = clientKeyFromRequest(request, salt, {
      trustProxyHeaders: true,
    });

    expect(key).toBe(hashClientKey("198.51.100.7", salt));
    expect(key).not.toContain("198.51.100.7");
    expect(key).not.toContain("10.0.0.1");
  });

  it("ignoresSpoofableProxyHeadersUnlessExplicitlyTrusted", () => {
    const salt = "test-salt";
    const request = new Request("https://shield.example/api/analyze", {
      headers: {
        "x-forwarded-for": "203.0.113.250",
        "x-real-ip": "203.0.113.251",
        "cf-connecting-ip": "203.0.113.252",
      },
    });

    expect(clientKeyFromRequest(request, salt)).toBe(
      hashClientKey("anonymous", salt),
    );
  });
});
