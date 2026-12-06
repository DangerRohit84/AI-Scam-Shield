import { vi } from "vitest";

import type { AnalyzeRouteRuntime } from "../../src/app/api/analyze/route";
import type { AnalyzeRequest } from "../../src/domain/schemas/request";
import type { AnalysisResult } from "../../src/domain/schemas/result";
import { parseServerEnv } from "../../src/server/env";
import type { Logger } from "../../src/server/logging/logger";
import { createRateLimiter } from "../../src/server/security/rate-limit";
import type { AnalyzeDeps } from "../../src/server/use-cases/analyze";
import { UrlPageCache } from "../../src/server/url/cache";

export const PHISHING_TEXT =
  "Your HDFC Bank account will be suspended within 24 hours. Share your OTP and pay the processing fee at http://hdfc-verify.example.com/login. Keep this confidential.";

export const TEST_NOW = new Date("2026-12-06T00:00:00.000Z");

export function createTestLogger(): Logger {
  return {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };
}

export function createTestDeps(
  overrides: Partial<AnalyzeDeps> = {},
): AnalyzeDeps {
  const env = overrides.env ?? parseServerEnv({} as NodeJS.ProcessEnv);
  const deps: AnalyzeDeps = {
    env,
    dns: {
      lookup: vi.fn(async () => [
        { address: "93.184.216.34", family: 4 as const },
      ]),
    },
    http: {
      request: vi.fn(async () => {
        throw new Error("unexpected transport call");
      }),
    },
    llm: null,
    clock: { now: () => TEST_NOW },
    logger: createTestLogger(),
    cache: new UrlPageCache({
      now: () => TEST_NOW.getTime(),
      salt: "cache-test-salt",
      ttlMs: 60_000,
    }),
    ...overrides,
  };

  return deps;
}

export type TestRuntime = AnalyzeRouteRuntime & {
  deps: AnalyzeDeps;
  analyzeSpy: ReturnType<typeof vi.fn>;
};

export function createTestRuntime(
  options: {
    deps?: Partial<AnalyzeDeps>;
    rateLimiter?: ReturnType<typeof createRateLimiter>;
    salt?: string;
    analyze?: (
      request: AnalyzeRequest,
      deps: AnalyzeDeps,
    ) => Promise<AnalysisResult>;
  } = {},
): TestRuntime {
  const deps = createTestDeps(options.deps);
  const analyzeSpy = vi.fn(
    options.analyze ??
      (async () => {
        throw new Error("analyze spy not configured");
      }),
  );

  return {
    env: deps.env,
    deps,
    rateLimiter:
      options.rateLimiter ?? createRateLimiter(deps.env.rateLimit),
    salt: options.salt ?? "client-test-salt",
    analyze: analyzeSpy,
    analyzeSpy,
  };
}

export function makeRequest(
  body: unknown,
  init: RequestInit = {},
): Request {
  const headers = new Headers(init.headers);

  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  if (!headers.has("x-forwarded-for")) {
    headers.set("x-forwarded-for", "203.0.113.5");
  }

  const method = init.method ?? "POST";
  const requestInit: RequestInit = {
    ...init,
    method,
    headers,
  };

  if (method !== "GET" && method !== "HEAD") {
    requestInit.body =
      typeof body === "string" ? body : JSON.stringify(body);
  }

  return new Request("https://shield.example/api/analyze", requestInit);
}
