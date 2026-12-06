import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { MAX_QUOTE_CHARS } from "../../domain/constants";
import type { PageContext } from "../../domain/analysis/types";
import type {
  Evidence,
  Signal,
  UrlFetchMeta,
} from "../../domain/schemas/result";
import { sanitizeEvidenceQuote } from "../../domain/analysis/detectors/shared";

export type CachedPage = {
  meta: UrlFetchMeta;
  title: string | null;
  excerpts: string[];
  formCounts: PageContext["formCounts"];
  warnings: string[];
  pageSignals: Signal[];
};

export type UrlPageCacheOptions = {
  limit?: number;
  ttlMs?: number;
  now: () => number;
  salt: string;
};

type CacheEntry = {
  readonly value: CachedPage;
  readonly expiresAt: number;
};

const MAX_CACHED_TITLE_CHARS = MAX_QUOTE_CHARS;
const MAX_CACHED_WARNINGS = 5;
const MAX_CACHED_EXCERPTS = 5;
const MAX_CACHED_WARNING_CHARS = 240;
const MAX_CACHE_ENTRIES = 100;
const MAX_CACHE_TTL_MS = 60_000;

/** Generate a process-random salt for the ephemeral page cache. */
export function createProcessSalt(): string {
  return randomBytes(32).toString("hex");
}

function normalizeUrlForKey(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

/** Hash a normalized URL with the process salt; the raw URL is never a key. */
export function hashUrlForKey(rawUrl: string, salt: string): string {
  return createHash("sha256")
    .update(salt)
    .update("\u0000")
    .update(normalizeUrlForKey(rawUrl))
    .digest("hex");
}

function truncate(value: string, maxChars: number): string {
  if (value.length <= maxChars) {
    return value;
  }

  let end = maxChars;
  const lastCodeUnit = value.charCodeAt(end - 1);
  if (lastCodeUnit >= 0xd800 && lastCodeUnit <= 0xdbff) {
    end -= 1;
  }

  return value.slice(0, end);
}

function cachedEvidence(evidence: Evidence): Evidence | null {
  if (evidence.kind === "text_span") {
    if (evidence.source !== "page") {
      return null;
    }

    const quote = truncate(
      sanitizeEvidenceQuote(evidence.quote),
      MAX_QUOTE_CHARS,
    );
    if (quote.length === 0) {
      return null;
    }

    return {
      kind: "text_span",
      source: "page",
      start: evidence.start,
      end: evidence.start + quote.length,
      quote,
    };
  }

  if (evidence.kind === "page_excerpt") {
    const quote = truncate(
      sanitizeEvidenceQuote(evidence.quote),
      MAX_QUOTE_CHARS,
    );
    if (quote.length === 0) {
      return null;
    }

    return {
      kind: "page_excerpt",
      field: evidence.field,
      quote,
    };
  }

  if (evidence.kind === "url_part") {
    // URL values can contain paths, query tokens, or fragments. Cache only a
    // derived fact and never the raw URL from page text.
    return {
      kind: "page_excerpt",
      field: "body",
      quote: "Page text contained a link.",
    };
  }

  return null;
}

function cachedSignal(signal: Signal): Signal | null {
  const seen = new Set<string>();
  const evidence: Evidence[] = [];

  for (const item of signal.evidence) {
    const bounded = cachedEvidence(item);
    if (bounded === null) {
      continue;
    }

    const key = JSON.stringify(bounded);
    if (!seen.has(key)) {
      seen.add(key);
      evidence.push(bounded);
    }
  }

  if (evidence.length === 0) {
    return null;
  }

  return {
    ...signal,
    evidence,
    tacticIds: [...signal.tacticIds],
  };
}

function collectExcerpts(signals: readonly Signal[]): string[] {
  const excerpts: string[] = [];
  const seen = new Set<string>();

  for (const signal of signals) {
    for (const evidence of signal.evidence) {
      if (
        evidence.kind !== "text_span" &&
        evidence.kind !== "page_excerpt"
      ) {
        continue;
      }

      const quote = truncate(
        sanitizeEvidenceQuote(evidence.quote),
        MAX_QUOTE_CHARS,
      );
      if (quote.length === 0 || seen.has(quote)) {
        continue;
      }

      seen.add(quote);
      excerpts.push(quote);
      if (excerpts.length === MAX_CACHED_EXCERPTS) {
        return excerpts;
      }
    }
  }

  return excerpts;
}

/**
 * Keep only derived page facts needed to rebuild a result. Raw URL, raw HTML,
 * and full page text are never copied into the cache object.
 */
export function toCachedPage(
  context: PageContext,
  meta: UrlFetchMeta,
  signals: readonly Signal[],
): CachedPage {
  const pageSignals = signals
    .map(cachedSignal)
    .filter((signal): signal is Signal => signal !== null);

  return {
    meta: { ...meta },
    title:
      context.title === null
        ? null
        : truncate(context.title, MAX_CACHED_TITLE_CHARS),
    excerpts: collectExcerpts(pageSignals),
    formCounts: { ...context.formCounts },
    warnings: context.warnings
      .slice(0, MAX_CACHED_WARNINGS)
      .map((warning) => truncate(warning, MAX_CACHED_WARNING_CHARS)),
    pageSignals,
  };
}

export class UrlPageCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly limit: number;
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly salt: string;

  constructor(options: UrlPageCacheOptions) {
    const limit = options.limit ?? MAX_CACHE_ENTRIES;
    const ttlMs = options.ttlMs ?? MAX_CACHE_TTL_MS;

    this.limit = Math.max(1, Math.floor(limit));
    this.ttlMs = Math.max(0, ttlMs);
    this.now = options.now;
    this.salt = options.salt;
  }

  keyFor(rawUrl: string): string {
    return hashUrlForKey(rawUrl, this.salt);
  }

  get(key: string): CachedPage | undefined {
    try {
      const entry = this.entries.get(key);
      if (entry === undefined) {
        return undefined;
      }

      if (entry.expiresAt <= this.now()) {
        this.entries.delete(key);
        return undefined;
      }

      // Re-insert to keep Map iteration ordered from least to most recent.
      this.entries.delete(key);
      this.entries.set(key, entry);
      return entry.value;
    } catch {
      return undefined;
    }
  }

  set(key: string, value: CachedPage): void {
    try {
      this.entries.delete(key);
      this.entries.set(key, {
        value,
        expiresAt: this.now() + this.ttlMs,
      });

      while (this.entries.size > this.limit) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) {
          break;
        }
        this.entries.delete(oldestKey);
      }
    } catch {
      // Cache failure is non-fatal by design.
    }
  }
}

/** Read through a cache without allowing a cache failure to break analysis. */
export function readCachedPage(
  cache: Pick<UrlPageCache, "keyFor" | "get">,
  rawUrl: string,
): CachedPage | undefined {
  try {
    return cache.get(cache.keyFor(rawUrl));
  } catch {
    return undefined;
  }
}

/** Write through a cache without allowing a cache failure to break analysis. */
export function writeCachedPage(
  cache: Pick<UrlPageCache, "keyFor" | "set">,
  rawUrl: string,
  value: CachedPage,
): void {
  try {
    cache.set(cache.keyFor(rawUrl), value);
  } catch {
    // Cache failure is non-fatal by design.
  }
}
