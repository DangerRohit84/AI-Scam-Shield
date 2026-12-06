import "server-only";

import { createHash, randomBytes } from "node:crypto";

import type { Result } from "../../domain/result";

export type RateLimitBucket = "analyze" | "ai";

export type RateLimitError = {
  retryAfterSeconds: number;
};

export type RateLimiter = {
  check(
    key: string,
    bucket: RateLimitBucket,
  ): Result<void, RateLimitError>;
};

type BucketConfig = {
  capacity: number;
  refillPerMs: number;
};

type BucketState = {
  tokens: number;
  updatedAt: number;
};

const ANALYZE_BURST = 5;
const AI_BURST = 2;
const MAX_BUCKETS = 10_000;

function bucketConfig(
  bucket: RateLimitBucket,
  config: { windowMs: number; analyzeMax: number; aiMax: number },
): BucketConfig {
  if (bucket === "analyze") {
    return {
      capacity: Math.min(ANALYZE_BURST, config.analyzeMax),
      refillPerMs: config.analyzeMax / config.windowMs,
    };
  }

  return {
    capacity: Math.min(AI_BURST, config.aiMax),
    refillPerMs: config.aiMax / config.windowMs,
  };
}

/**
 * In-process token bucket. The caller supplies an opaque, already-hashed key;
 * raw IPs must never reach this map or a log.
 */
export function createRateLimiter(
  config: { windowMs: number; analyzeMax: number; aiMax: number },
  now: () => number = Date.now,
): RateLimiter {
  const states = new Map<string, BucketState>();
  const configs: Record<RateLimitBucket, BucketConfig> = {
    analyze: bucketConfig("analyze", config),
    ai: bucketConfig("ai", config),
  };

  const prune = (nowMs: number): void => {
    if (states.size <= MAX_BUCKETS) {
      return;
    }

    for (const [key, state] of states) {
      if (nowMs - state.updatedAt > config.windowMs) {
        states.delete(key);
      }
      if (states.size <= MAX_BUCKETS) {
        return;
      }
    }

    for (const key of states.keys()) {
      states.delete(key);
      if (states.size <= MAX_BUCKETS) {
        return;
      }
    }
  };

  return {
    check(key, bucket) {
      const nowMs = now();
      const bucketConfigValue = configs[bucket];
      const stateKey = `${bucket}:${key}`;
      const existing = states.get(stateKey);
      const state: BucketState =
        existing === undefined
          ? { tokens: bucketConfigValue.capacity, updatedAt: nowMs }
          : existing;

      const elapsedMs = Math.max(0, nowMs - state.updatedAt);
      state.tokens = Math.min(
        bucketConfigValue.capacity,
        state.tokens + elapsedMs * bucketConfigValue.refillPerMs,
      );
      state.updatedAt = nowMs;

      if (state.tokens >= 1) {
        state.tokens -= 1;
        states.set(stateKey, state);
        return { ok: true, value: undefined };
      }

      states.set(stateKey, state);
      prune(nowMs);

      const retryAfterMs =
        bucketConfigValue.refillPerMs > 0
          ? (1 - state.tokens) / bucketConfigValue.refillPerMs
          : config.windowMs;

      return {
        ok: false,
        error: {
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        },
      };
    },
  };
}

/** Salt for hashing client identifiers; never expose or log it. */
export function createRateLimitSalt(): string {
  return randomBytes(32).toString("hex");
}

/** SHA-256 of a client identifier. The raw value is not stored. */
export function hashClientKey(clientKey: string, salt: string): string {
  return createHash("sha256")
    .update(salt)
    .update("\u0000")
    .update(clientKey)
    .digest("hex");
}

function firstHeaderValue(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  const first = value.split(",")[0]?.trim() ?? "";
  return first.length === 0 ? null : first.slice(0, 256);
}

/**
 * Derive a stable client bucket key from proxy headers. The returned value is
 * salted/hashed so a raw IP never becomes a map key or log field.
 */
export function clientKeyFromRequest(request: Request, salt: string): string {
  const forwarded = firstHeaderValue(
    request.headers.get("x-forwarded-for"),
  );
  const realIp = firstHeaderValue(request.headers.get("x-real-ip"));
  const cloudflareIp = firstHeaderValue(
    request.headers.get("cf-connecting-ip"),
  );
  const raw = forwarded ?? realIp ?? cloudflareIp ?? "anonymous";

  return hashClientKey(raw, salt);
}
