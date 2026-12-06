import { Buffer } from "node:buffer";

import { describe, expect, it, vi } from "vitest";

import { createAnalyzeHandler } from "../../src/app/api/analyze/route";
import { computeDeterministicResultHash } from "../../src/domain/analysis/canonical";
import { analyzeText } from "../../src/domain/analysis/engine";
import type { AnalyzeRequest } from "../../src/domain/schemas/request";
import { parseAnalysisResult } from "../../src/domain/schemas/result";
import type { LlmPort } from "../../src/server/llm/types";
import { parseServerEnv } from "../../src/server/env";
import { analyzeUseCase } from "../../src/server/use-cases/analyze";
import wording from "../fixtures/llm/wording.json";
import {
  PHISHING_TEXT,
  createTestDeps,
  createTestRuntime,
  makeRequest,
} from "./test-helpers";

const TEXT_REQUEST: AnalyzeRequest = {
  kind: "text",
  channel: "message",
  text: PHISHING_TEXT,
  aiExplanation: false,
};

const PAGE_HTML = [
  "<html><head><title>HDFC Bank account</title></head><body>",
  "<p>Your account will be suspended. Share your OTP now.</p>",
  '<form action="https://collect.example/steal"><input type="password"></form>',
  "</body></html>",
].join("");

describe("POST /api/analyze", () => {
  it("postAnalyzeReturnsSchemaValidNoStoreResult", async () => {
    const runtime = createTestRuntime({ analyze: analyzeUseCase });
    const response = await createAnalyzeHandler(runtime)(
      makeRequest(TEXT_REQUEST),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/u);
    const body: unknown = await response.json();
    const parsed = parseAnalysisResult(body);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      throw new Error(parsed.error.join("; "));
    }
    expect(parsed.value.signals.length).toBeGreaterThan(0);
    expect(parsed.value.meta.llmRequested).toBe(false);
    expect(parsed.value.aiExplanation).toBeUndefined();
  });

  it("acceptsSameOriginBrowserFetchWhenProxyHostDiffersFromRequestUrl", async () => {
    const runtime = createTestRuntime({ analyze: analyzeUseCase });
    const response = await createAnalyzeHandler(runtime)(
      makeRequest(TEXT_REQUEST, {
        headers: {
          origin: "http://127.0.0.1:3000",
          host: "127.0.0.1:3000",
          "sec-fetch-site": "same-origin",
        },
      }),
    );

    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    expect(parseAnalysisResult(body).ok).toBe(true);
  });

  it("rejectsOversizedAndMalformedPayloadsWithSafeErrors", async () => {
    const runtime = createTestRuntime();
    const handler = createAnalyzeHandler(runtime);

    const invalidJson = await handler(makeRequest("{"));
    expect(invalidJson.status).toBe(400);
    const invalidJsonText = await invalidJson.clone().text();
    expect(await invalidJson.json()).toMatchObject({
      error: { code: "invalid_input" },
    });

    const invalidSchema = await handler(
      makeRequest({
        kind: "text",
        channel: "message",
        text: "x".repeat(20_001),
      }),
    );
    expect(invalidSchema.status).toBe(400);
    expect(await invalidSchema.json()).toMatchObject({
      error: { code: "invalid_input" },
    });

    const oversized = await handler(
      makeRequest({
        kind: "text",
        channel: "message",
        text: "oversized-marker-".repeat(5_000),
      }),
    );
    expect(oversized.status).toBe(413);
    const oversizedText = await oversized.clone().text();
    expect(await oversized.json()).toMatchObject({
      error: { code: "payload_too_large" },
    });

    const wrongType = await handler(
      makeRequest(TEXT_REQUEST, {
        headers: { "content-type": "text/plain" },
      }),
    );
    expect(wrongType.status).toBe(415);
    const wrongTypeText = await wrongType.clone().text();
    expect(await wrongType.json()).toMatchObject({
      error: { code: "unsupported_media_type" },
    });

    const wrongMethod = await handler(makeRequest(null, { method: "GET" }));
    expect(wrongMethod.status).toBe(405);
    expect(wrongMethod.headers.get("allow")).toBe("POST");
    expect(await wrongMethod.json()).toMatchObject({
      error: { code: "method_not_allowed" },
    });

    const crossSite = await handler(
      makeRequest(TEXT_REQUEST, {
        headers: { origin: "https://evil.example" },
      }),
    );
    expect(crossSite.status).toBe(403);
    const crossSiteText = await crossSite.clone().text();
    expect(await crossSite.json()).toMatchObject({
      error: { code: "origin_rejected" },
    });

    for (const text of [
      invalidJsonText,
      oversizedText,
      wrongTypeText,
      crossSiteText,
    ]) {
      expect(text).not.toContain(PHISHING_TEXT);
      expect(text).not.toContain("oversized-marker");
      expect(text).not.toMatch(/\bat .+:\d+:\d+/u);
      expect(text).not.toContain("stack");
    }
  });

  it("enforcesRuntimeConfiguredBodyAndTextLimits", async () => {
    const lowered = parseServerEnv({
      NODE_ENV: "test",
      MAX_BODY_BYTES: "200",
      MAX_TEXT_CHARS: "20",
    });
    const loweredHandler = createAnalyzeHandler(
      createTestRuntime({ deps: { env: lowered }, analyze: analyzeUseCase }),
    );

    const oversizedBody = await loweredHandler(makeRequest(TEXT_REQUEST));
    expect(oversizedBody.status).toBe(413);
    expect(await oversizedBody.json()).toMatchObject({
      error: { code: "payload_too_large" },
    });

    const textTooLong = await loweredHandler(
      makeRequest({
        kind: "text",
        channel: "message",
        text: "x".repeat(21),
        aiExplanation: false,
      }),
    );
    expect(textTooLong.status).toBe(400);
    expect(await textTooLong.json()).toMatchObject({
      error: { code: "invalid_input" },
    });

    const raised = parseServerEnv({
      NODE_ENV: "test",
      MAX_BODY_BYTES: "100000",
      MAX_TEXT_CHARS: "50000",
    });
    const raisedHandler = createAnalyzeHandler(
      createTestRuntime({ deps: { env: raised }, analyze: analyzeUseCase }),
    );

    const stillOversized = await raisedHandler(
      makeRequest({
        kind: "text",
        channel: "message",
        text: "oversized-marker-".repeat(4_500),
        aiExplanation: false,
      }),
    );
    expect(stillOversized.status).toBe(413);

    const stillTooLong = await raisedHandler(
      makeRequest({
        kind: "text",
        channel: "message",
        text: "x".repeat(20_001),
        aiExplanation: false,
      }),
    );
    expect(stillTooLong.status).toBe(400);
  });

  it("rateLimitsAnalyzeAndAiBucketsSeparately", async () => {
    const trustedEnv = parseServerEnv({
      NODE_ENV: "test",
      TRUST_PROXY_HEADERS: "true",
    });
    const analyzeRuntime = createTestRuntime({
      deps: { env: trustedEnv },
      analyze: analyzeUseCase,
    });
    const analyzeHandler = createAnalyzeHandler(analyzeRuntime);
    const sameClient = { headers: { "x-forwarded-for": "198.51.100.7" } };

    for (let index = 0; index < 5; index += 1) {
      const response = await analyzeHandler(
        makeRequest(TEXT_REQUEST, sameClient),
      );
      expect(response.status, `request ${index + 1}`).toBe(200);
    }

    const limited = await analyzeHandler(
      makeRequest(TEXT_REQUEST, sameClient),
    );
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThanOrEqual(
      1,
    );
    expect(await limited.json()).toMatchObject({
      error: { code: "rate_limited" },
    });

    const otherClient = await analyzeHandler(
      makeRequest(TEXT_REQUEST, {
        headers: { "x-forwarded-for": "198.51.100.8" },
      }),
    );
    expect(otherClient.status).toBe(200);

    const aiRuntime = createTestRuntime({
      deps: { env: trustedEnv },
      analyze: analyzeUseCase,
    });
    const aiHandler = createAnalyzeHandler(aiRuntime);
    const aiRequest = { ...TEXT_REQUEST, aiExplanation: true };

    for (let index = 0; index < 2; index += 1) {
      const response = await aiHandler(
        makeRequest(aiRequest, {
          headers: { "x-forwarded-for": "203.0.113.9" },
        }),
      );
      expect(response.status, `ai request ${index + 1}`).toBe(200);
    }

    const aiLimited = await aiHandler(
      makeRequest(aiRequest, {
        headers: { "x-forwarded-for": "203.0.113.9" },
      }),
    );
    expect(aiLimited.status).toBe(429);
    expect(Number(aiLimited.headers.get("retry-after"))).toBeGreaterThanOrEqual(
      1,
    );
    expect(aiRuntime.analyzeSpy).toHaveBeenCalledTimes(2);

    const fallbackBody: unknown = await (
      await aiHandler(
        makeRequest(aiRequest, {
          headers: { "x-forwarded-for": "203.0.113.10" },
        }),
      )
    ).json();
    const fallback = parseAnalysisResult(fallbackBody);
    expect(fallback.ok).toBe(true);
    if (fallback.ok) {
      expect(fallback.value.meta.llmRequested).toBe(true);
      expect(fallback.value.aiExplanation?.status).toBe("fallback");
    }
  });

  it("ignoresSpoofedForwardedHeadersUnlessProxyTrustIsConfigured", async () => {
    const runtime = createTestRuntime({ analyze: analyzeUseCase });
    const handler = createAnalyzeHandler(runtime);

    for (let index = 0; index < 5; index += 1) {
      const response = await handler(
        makeRequest(TEXT_REQUEST, {
          headers: { "x-forwarded-for": `198.51.100.${index + 1}` },
        }),
      );
      expect(response.status, `request ${index + 1}`).toBe(200);
    }

    const spoofed = await handler(
      makeRequest(TEXT_REQUEST, {
        headers: { "x-forwarded-for": "203.0.113.99" },
      }),
    );
    expect(spoofed.status).toBe(429);
  });

  it("aiRequestedWithoutProviderReturnsDeterministicFallbackWithOneCall", async () => {
    const runtime = createTestRuntime({ analyze: analyzeUseCase });
    const response = await createAnalyzeHandler(runtime)(
      makeRequest({ ...TEXT_REQUEST, aiExplanation: true }),
    );

    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    const parsed = parseAnalysisResult(body);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      throw new Error(parsed.error.join("; "));
    }

    expect(runtime.analyzeSpy).toHaveBeenCalledTimes(1);
    expect(parsed.value.meta.llmRequested).toBe(true);
    expect(parsed.value.aiExplanation).toMatchObject({
      status: "fallback",
      basedOnResultHash: parsed.value.meta.deterministicResultHash,
    });
    expect(parsed.value.aiExplanation?.text).toBeUndefined();
  });

  it("singleRequestRunsDeterministicOnceAndDoesNotRecomputeForAi", async () => {
    const llm: LlmPort = {
      enhance: vi.fn(async (snapshot) => ({
        ok: true as const,
        value: {
          text: wording.text,
          basedOnResultHash: snapshot.hash,
        },
      })),
    };
    const http = {
      request: vi.fn(async () => ({
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
        body: Buffer.from(PAGE_HTML, "utf8"),
        bytesRead: Buffer.byteLength(PAGE_HTML, "utf8"),
      })),
    };
    const runtime = createTestRuntime({
      analyze: analyzeUseCase,
      deps: { llm, http },
    });
    const handler = createAnalyzeHandler(runtime);
    const request = { kind: "url" as const, url: "https://example.com/offer", aiExplanation: true };

    const response = await handler(makeRequest(request));
    expect(response.status).toBe(200);
    const body: unknown = await response.json();
    const parsed = parseAnalysisResult(body);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      throw new Error(parsed.error.join("; "));
    }

    expect(runtime.analyzeSpy).toHaveBeenCalledTimes(1);
    expect(http.request).toHaveBeenCalledTimes(1);
    expect(llm.enhance).toHaveBeenCalledTimes(1);
    expect(parsed.value.aiExplanation?.status).toBe("used");
    expect(parsed.value.aiExplanation?.basedOnResultHash).toBe(
      parsed.value.meta.deterministicResultHash,
    );
    expect(computeDeterministicResultHash(parsed.value)).toBe(
      parsed.value.meta.deterministicResultHash,
    );

    const second = await handler(makeRequest(request));
    expect(second.status).toBe(200);
    expect(http.request).toHaveBeenCalledTimes(1);
    expect(llm.enhance).toHaveBeenCalledTimes(2);
  });

  it("invalidUrlReturns400WithoutAnalysisOrFetch", async () => {
    const http = { request: vi.fn() };
    const runtime = createTestRuntime({ deps: { http } });
    const response = await createAnalyzeHandler(runtime)(
      makeRequest({ kind: "url", url: "javascript:alert(1)", aiExplanation: false }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "invalid_input" },
    });
    expect(runtime.analyzeSpy).not.toHaveBeenCalled();
    expect(http.request).not.toHaveBeenCalled();
  });

  it("blockedAndFailedUrlsReturnValidDegradedResults", async () => {
    const blockedHttp = { request: vi.fn() };
    const blockedRuntime = createTestRuntime({
      analyze: analyzeUseCase,
      deps: {
        dns: {
          lookup: vi.fn(async () => [
            { address: "127.0.0.1", family: 4 as const },
          ]),
        },
        http: blockedHttp,
      },
    });
    const blocked = await createAnalyzeHandler(blockedRuntime)(
      makeRequest({ kind: "url", url: "https://example.com", aiExplanation: false }),
    );
    expect(blocked.status).toBe(200);
    const blockedBody: unknown = await blocked.json();
    const blockedParsed = parseAnalysisResult(blockedBody);
    expect(blockedParsed.ok).toBe(true);
    if (blockedParsed.ok) {
      expect(blockedParsed.value.meta.urlFetch.status).toBe("blocked");
    }
    expect(blockedHttp.request).not.toHaveBeenCalled();

    const failedHttp = {
      request: vi.fn(async () => {
        throw new Error("connection refused");
      }),
    };
    const failedRuntime = createTestRuntime({
      analyze: analyzeUseCase,
      deps: { http: failedHttp },
    });
    const failed = await createAnalyzeHandler(failedRuntime)(
      makeRequest({ kind: "url", url: "https://example.com", aiExplanation: false }),
    );
    expect(failed.status).toBe(200);
    const failedBody: unknown = await failed.json();
    const failedParsed = parseAnalysisResult(failedBody);
    expect(failedParsed.ok).toBe(true);
    if (failedParsed.ok) {
      expect(failedParsed.value.meta.urlFetch.status).toBe("failed");
    }
    expect(failedHttp.request).toHaveBeenCalledTimes(1);
  });

  it("textInputNeverTouchesTheNetwork", async () => {
    const http = { request: vi.fn() };
    const runtime = createTestRuntime({
      analyze: analyzeUseCase,
      deps: { http },
    });
    const response = await createAnalyzeHandler(runtime)(
      makeRequest({
        kind: "text",
        channel: "message",
        text: PHISHING_TEXT,
        aiExplanation: false,
      }),
    );
    expect(response.status).toBe(200);
    expect(http.request).not.toHaveBeenCalled();
  });
});

describe("analyze use case baseline", () => {
  it("returns a valid deterministic result for text without AI", async () => {
    const deps = createTestDeps();
    const result = await analyzeUseCase(
      {
        kind: "text",
        channel: "email",
        text: TEXT_REQUEST.kind === "text" ? TEXT_REQUEST.text : "",
        aiExplanation: false,
      },
      deps,
    );

    expect(parseAnalysisResult(result).ok).toBe(true);
    expect(result.meta.llmRequested).toBe(false);
    expect(result.aiExplanation).toBeUndefined();
    expect(result).toEqual(analyzeText({ kind: "email", text: PHISHING_TEXT }));
  });
});
