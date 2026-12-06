import "server-only";

import {
  canonicalizeAssessment,
  computeDeterministicResultHash,
} from "../../domain/analysis/canonical";
import {
  analyzeText,
  analyzeUrlString,
} from "../../domain/analysis/engine";
import { parseUrlInput } from "../../domain/parsing/url";
import { parseAnalysisResult } from "../../domain/schemas/result";
import type { AnalyzeRequest } from "../../domain/schemas/request";
import type { AnalysisResult, UrlFetchMeta } from "../../domain/schemas/result";
import type { LlmPort } from "../llm/types";
import type { ServerEnv } from "../env";
import type { Logger } from "../logging/logger";
import {
  readCachedPage,
  toCachedPage,
  writeCachedPage,
  type UrlPageCache,
} from "../url/cache";
import { fetchPublicPage } from "../url/fetcher";
import { extractPageContext } from "../url/html-text";
import { detectPageSignals } from "../url/page-signals";
import type { DnsPort, HttpTransport } from "../url/types";
import { applyAiWording } from "../llm/client";

export type AnalyzeDeps = {
  env: ServerEnv;
  dns: DnsPort;
  http: HttpTransport;
  llm: LlmPort | null;
  clock: { now(): Date };
  logger: Logger;
  cache: UrlPageCache;
};

/** The route maps this to a 400 before any analysis/fetch side effect. */
export class InvalidAnalyzeUrlError extends Error {
  constructor() {
    super("invalid_url");
    this.name = "InvalidAnalyzeUrlError";
  }
}

function asRequestedResult(
  result: AnalysisResult,
  requested: boolean,
): AnalysisResult {
  return {
    ...result,
    meta: { ...result.meta, llmRequested: requested },
  };
}

async function applyOptionalAi(
  result: AnalysisResult,
  requested: boolean,
  llm: LlmPort | null,
  logger: Logger,
): Promise<AnalysisResult> {
  if (!requested) {
    return result;
  }

  const hash = computeDeterministicResultHash(result);
  if (hash !== result.meta.deterministicResultHash) {
    throw new Error("deterministic_hash_mismatch");
  }

  if (llm === null) {
    const fallback = applyAiWording(result, {
      ok: false,
      error: "not_configured",
    });
    logger.info("analyze.llm", { status: "fallback", reason: "not_configured" });
    return fallback;
  }

  const outcome = await llm
    .enhance(
      {
        hash,
        assessment: canonicalizeAssessment(result),
      },
      new AbortController().signal,
    )
    .catch(() => ({ ok: false as const, error: "provider_error" as const }));

  const applied = applyAiWording(result, outcome);
  logger.info("analyze.llm", {
    status: applied.aiExplanation?.status ?? "missing",
    reason: outcome.ok ? undefined : outcome.error,
  });
  return applied;
}

async function analyzeUrlRequest(
  request: Extract<AnalyzeRequest, { kind: "url" }>,
  deps: AnalyzeDeps,
): Promise<AnalysisResult> {
  const parsed = parseUrlInput(request.url);
  if (!parsed.ok) {
    throw new InvalidAnalyzeUrlError();
  }

  const cached = readCachedPage(deps.cache, request.url);
  let fetchMeta: UrlFetchMeta;
  let pageSignals: ReturnType<typeof detectPageSignals> | undefined;

  if (cached !== undefined) {
    fetchMeta = cached.meta;
    pageSignals = cached.pageSignals;
    deps.logger.info("analyze.url_cache", { hit: true });
  } else {
    const fetched = await fetchPublicPage(request.url, {
      dns: deps.dns,
      http: deps.http,
      now: () => deps.clock.now().getTime(),
      limits: {
        timeoutMs: deps.env.urlFetch.timeoutMs,
        maxBytes: deps.env.urlFetch.maxBytes,
        maxRedirects: deps.env.urlFetch.maxRedirects,
      },
    });
    fetchMeta = fetched.meta;
    deps.logger.info("analyze.url_fetch", {
      status: fetchMeta.status,
      reason: fetchMeta.reason,
      httpStatus: fetchMeta.httpStatus,
    });

    if (fetched.page !== null) {
      const context = extractPageContext(
        fetched.page.html,
        fetched.page.finalUrl,
      );
      pageSignals = detectPageSignals(context);
      writeCachedPage(
        deps.cache,
        request.url,
        toCachedPage(context, fetchMeta, pageSignals),
      );
    }
  }

  if (pageSignals === undefined) {
    return analyzeUrlString({
      url: request.url,
      fetchMeta,
    });
  }

  return analyzeUrlString({
    url: request.url,
    fetchMeta,
    pageSignals,
  });
}

/**
 * One request, one deterministic analysis, at most one AI wording attempt, no
 * refetch/recompute after AI. The deterministic hash is immutable once set.
 */
export async function analyzeUseCase(
  request: AnalyzeRequest,
  deps: AnalyzeDeps,
): Promise<AnalysisResult> {
  const startedAt = deps.clock.now().getTime();

  const deterministic =
    request.kind === "text"
      ? analyzeText({ kind: request.channel, text: request.text })
      : await analyzeUrlRequest(request, deps);

  const requested = asRequestedResult(deterministic, request.aiExplanation);
  const applied = await applyOptionalAi(
    requested,
    request.aiExplanation,
    deps.llm,
    deps.logger,
  );

  const durationMs = Math.max(
    0,
    Math.round(deps.clock.now().getTime() - startedAt),
  );
  const final: AnalysisResult = {
    ...applied,
    meta: { ...applied.meta, durationMs },
  };
  const validated = parseAnalysisResult(final);

  if (!validated.ok) {
    throw new Error("result_contract_failed");
  }

  return validated.value;
}
