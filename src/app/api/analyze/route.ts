import { randomUUID } from "node:crypto";

import type { AnalyzeRequest } from "../../../domain/schemas/request";
import { parseAnalyzeRequest } from "../../../domain/schemas/request";
import type { ApiError, ApiErrorCode } from "../../../domain/schemas/error";
import type { AnalysisResult } from "../../../domain/schemas/result";
import { parseUrlInput } from "../../../domain/parsing/url";
import type { ServerEnv } from "../../../server/env";
import { parseServerEnv } from "../../../server/env";
import { createLlmPort } from "../../../server/llm/client";
import type { LlmPort } from "../../../server/llm/types";
import { createJsonLogger } from "../../../server/logging/logger";
import {
  clientKeyFromRequest,
  createRateLimitSalt,
  createRateLimiter,
  type RateLimiter,
} from "../../../server/security/rate-limit";
import { guardAnalyzeRequest } from "../../../server/security/request-guard";
import {
  InvalidAnalyzeUrlError,
  analyzeUseCase,
  type AnalyzeDeps,
} from "../../../server/use-cases/analyze";
import {
  UrlPageCache,
  createProcessSalt,
} from "../../../server/url/cache";
import {
  createNodeDnsPort,
  createNodeHttpTransport,
} from "../../../server/url/node-adapters";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type AnalyzeRouteRuntime = {
  env: ServerEnv;
  deps: AnalyzeDeps;
  rateLimiter: RateLimiter;
  salt: string;
  /** Test seam; production uses the module-level use case. */
  analyze?: (
    request: AnalyzeRequest,
    deps: AnalyzeDeps,
  ) => Promise<AnalysisResult>;
};

const ERROR_MESSAGES: Record<ApiErrorCode, string> = {
  invalid_input: "Check the request and try again.",
  payload_too_large: "Request body is too large.",
  unsupported_media_type: "Send an application/json request body.",
  method_not_allowed: "Use POST for this endpoint.",
  rate_limited: "Too many requests. Try again shortly.",
  origin_rejected: "Requests from another site are not allowed.",
  internal_error: "Unable to analyze this request right now.",
};

const ERROR_STATUS: Record<ApiErrorCode, number> = {
  invalid_input: 400,
  payload_too_large: 413,
  unsupported_media_type: 415,
  method_not_allowed: 405,
  rate_limited: 429,
  origin_rejected: 403,
  internal_error: 500,
};

function responseHeaders(
  requestId: string,
  extra: Record<string, string> = {},
): Headers {
  return new Headers({
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Request-Id": requestId,
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
}

function errorResponse(
  requestId: string,
  code: ApiErrorCode,
  fieldErrors?: Record<string, string[]>,
): Response {
  const body: ApiError = {
    error: {
      code,
      message: ERROR_MESSAGES[code],
      ...(fieldErrors === undefined ? {} : { fieldErrors }),
    },
    requestId,
  };
  const extra: Record<string, string> = {};

  if (code === "method_not_allowed") {
    extra.Allow = "POST";
  }

  return new Response(JSON.stringify(body), {
    status: ERROR_STATUS[code],
    headers: responseHeaders(requestId, extra),
  });
}

function successResponse(
  requestId: string,
  result: AnalysisResult,
): Response {
  return new Response(JSON.stringify(result), {
    status: 200,
    headers: responseHeaders(requestId),
  });
}

function invalidUrlResponse(requestId: string): Response {
  return errorResponse(requestId, "invalid_input", {
    url: ["Enter a full http or https URL."],
  });
}

function validUrlSyntax(request: AnalyzeRequest): boolean {
  return request.kind !== "url" || parseUrlInput(request.url).ok;
}

function buildDefaultRuntime(): AnalyzeRouteRuntime {
  const env = parseServerEnv(process.env);
  const logger = createJsonLogger(env.logLevel);
  const cacheSalt = createProcessSalt();
  const llm: LlmPort | null = createLlmPort(env.llm);

  const deps: AnalyzeDeps = {
    env,
    dns: createNodeDnsPort(),
    http: createNodeHttpTransport(),
    llm,
    clock: { now: () => new Date() },
    logger,
    cache: new UrlPageCache({
      ttlMs: env.urlFetch.cacheTtlMs,
      now: () => Date.now(),
      salt: cacheSalt,
    }),
  };

  return {
    env,
    deps,
    rateLimiter: createRateLimiter(env.rateLimit),
    salt: createRateLimitSalt(),
  };
}

let defaultRuntime: AnalyzeRouteRuntime | null = null;

function getDefaultRuntime(): AnalyzeRouteRuntime {
  defaultRuntime ??= buildDefaultRuntime();
  return defaultRuntime;
}

/** Testable route shell with all I/O injected through `runtime`. */
export function createAnalyzeHandler(
  runtime: AnalyzeRouteRuntime,
): (request: Request) => Promise<Response> {
  return async (request: Request): Promise<Response> => {
    const guarded = await guardAnalyzeRequest(request, {
      maxBodyBytes: runtime.env.limits.maxBodyBytes,
    });

    if (!guarded.ok) {
      return errorResponse(
        guarded.error.requestId,
        guarded.error.error.code,
        guarded.error.error.fieldErrors,
      );
    }

    const { requestId, body } = guarded.value;
    const parsed = parseAnalyzeRequest(body, runtime.env.limits);

    if (!parsed.ok) {
      return errorResponse(requestId, "invalid_input", parsed.error);
    }

    if (!validUrlSyntax(parsed.value)) {
      return invalidUrlResponse(requestId);
    }

    const clientKey = clientKeyFromRequest(request, runtime.salt, {
      trustProxyHeaders: runtime.env.trustProxyHeaders,
    });
    const analyzeLimit = runtime.rateLimiter.check(clientKey, "analyze");

    if (!analyzeLimit.ok) {
      const response = errorResponse(requestId, "rate_limited");
      response.headers.set(
        "Retry-After",
        String(analyzeLimit.error.retryAfterSeconds),
      );
      return response;
    }

    if (parsed.value.aiExplanation) {
      const aiLimit = runtime.rateLimiter.check(clientKey, "ai");

      if (!aiLimit.ok) {
        const response = errorResponse(requestId, "rate_limited");
        response.headers.set(
          "Retry-After",
          String(aiLimit.error.retryAfterSeconds),
        );
        return response;
      }
    }

    try {
      const analyze = runtime.analyze ?? analyzeUseCase;
      const result = await analyze(parsed.value, runtime.deps);
      return successResponse(requestId, result);
    } catch (error) {
      if (error instanceof InvalidAnalyzeUrlError) {
        return invalidUrlResponse(requestId);
      }

      runtime.deps.logger.error("api.analyze", {
        code: "internal_error",
        name: error instanceof Error ? error.name : "unknown",
      });
      return errorResponse(requestId, "internal_error");
    }
  };
}

export async function POST(request: Request): Promise<Response> {
  try {
    return await createAnalyzeHandler(getDefaultRuntime())(request);
  } catch {
    return errorResponse(randomUUID(), "internal_error");
  }
}
