import { getDomain } from "tldts";

import { MAX_URL_CHARS, MAX_URL_HOST_CHARS } from "../constants";
import type { Result } from "../result";

/** A lexical URL occurrence in free text; extraction never fetches it. */
export type ExtractedUrl = {
  /** Exact original substring; always `text.slice(start, end)`. */
  raw: string;
  start: number;
  end: number;
  parsed: URL;
};

/** The parsed, non-fetched view of one URL-mode input. */
export type ParsedUrlInput = {
  /** Original input string, byte-for-byte. */
  raw: string;
  parsed: URL;
  /** Lowercased/IDNA-normalized hostname used for later checks. */
  hostname: string;
  /** Registrable domain from the public suffix list, when derivable. */
  registrableDomain: string | null;
  scheme: "http:" | "https:";
  /** Effective port, or `null` for the scheme default. */
  port: number | null;
  /** True when `user:pass@` appears; retained as a lexical signal only. */
  hasCredentials: boolean;
};

export type ParseUrlError = "invalid_url" | "unsupported_scheme" | "too_long";

const URL_CANDIDATE_PATTERN = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const SCHEME_PATTERN = /^([A-Za-z][A-Za-z0-9+.-]*):/;
const HTTP_AUTHORITY_PATTERN = /^https?:\/\/([^/?#]*)/i;
const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f-\u009f]/;
const TRAILING_PUNCTUATION = ".,;:!?'\"";
const CLOSING_TO_OPENING: Readonly<Record<string, string>> = {
  ")": "(",
  "]": "[",
  "}": "{",
};
const MAX_LABEL_CHARS = 63;

function countCharacter(value: string, character: string): number {
  let count = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (value.charAt(index) === character) {
      count += 1;
    }
  }

  return count;
}

/**
 * Trim sentence punctuation and unbalanced closing brackets from a lexical
 * URL candidate. Balanced brackets stay because they can be part of a real
 * path (for example `/wiki/Scam_(fraud)`).
 */
function cleanUrlCandidate(candidate: string): string {
  let value = candidate;

  while (value.length > 0) {
    const last = value.charAt(value.length - 1);

    if (TRAILING_PUNCTUATION.includes(last)) {
      value = value.slice(0, -1);
      continue;
    }

    const opening = CLOSING_TO_OPENING[last];
    if (
      opening !== undefined &&
      countCharacter(value, last) > countCharacter(value, opening)
    ) {
      value = value.slice(0, -1);
      continue;
    }

    break;
  }

  return value;
}

function isHostnameStructurallyValid(hostname: string): boolean {
  if (hostname.length === 0 || hostname.length > MAX_URL_HOST_CHARS) {
    return false;
  }

  // The WHATWG parser rejects whitespace hosts and strips tab/newline, while
  // `parseUrlInput` rejects raw control characters before parsing.
  // Bracketed IPv6 literals are valid URL syntax; the fetch guard rejects
  // them later before any network request.
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    return true;
  }

  const withoutTrailingDot = hostname.endsWith(".")
    ? hostname.slice(0, -1)
    : hostname;
  if (withoutTrailingDot.length === 0) {
    return false;
  }

  for (const label of withoutTrailingDot.split(".")) {
    if (label.length === 0 || label.length > MAX_LABEL_CHARS) {
      return false;
    }
  }

  return true;
}

/**
 * Extract up to `max` lexical `http(s)` URLs in document order. No fetching,
 * no network access, and no URL rewriting: `raw` is always exactly
 * `text.slice(start, end)`.
 */
export function extractUrls(text: string, max = 5): ExtractedUrl[] {
  if (max <= 0 || text.length === 0) {
    return [];
  }

  const results: ExtractedUrl[] = [];
  const pattern = new RegExp(URL_CANDIDATE_PATTERN.source, "gi");

  for (const match of text.matchAll(pattern)) {
    const candidate = match[0];
    const start = match.index;
    if (candidate === undefined || start === undefined) {
      continue;
    }

    const cleaned = cleanUrlCandidate(candidate);
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      continue;
    }

    results.push({
      raw: text.slice(start, start + cleaned.length),
      start,
      end: start + cleaned.length,
      parsed,
    });

    if (results.length === max) {
      break;
    }
  }

  return results;
}

/**
 * Parse one URL-mode input for lexical analysis.
 *
 * Schemas other than `http:`/`https:` are rejected before any use. Credentials
 * and non-default ports are deliberately retained as lexical signals; the
 * server fetch guard rejects them later. Hostnames are normalized for checks
 * while `raw` and `parsed` keep the user's original value.
 */
export function parseUrlInput(
  raw: string,
): Result<ParsedUrlInput, ParseUrlError> {
  if (raw.length > MAX_URL_CHARS) {
    return { ok: false, error: "too_long" };
  }

  if (raw.length === 0 || CONTROL_CHARACTER_PATTERN.test(raw)) {
    return { ok: false, error: "invalid_url" };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "invalid_url" };
  }

  const schemeMatch = SCHEME_PATTERN.exec(trimmed);
  const schemeName = schemeMatch?.[1];
  if (schemeName === undefined) {
    return { ok: false, error: "invalid_url" };
  }

  const lowerScheme = schemeName.toLowerCase();
  if (lowerScheme !== "http" && lowerScheme !== "https") {
    return { ok: false, error: "unsupported_scheme" };
  }

  // Require an explicit, non-empty authority; `http:example.com`,
  // `http:///foo`, and backslash variants are rejected instead of silently
  // normalized.
  const authorityMatch = HTTP_AUTHORITY_PATTERN.exec(trimmed);
  const authority = authorityMatch?.[1];
  if (authority === undefined || authority.length === 0) {
    return { ok: false, error: "invalid_url" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "invalid_url" };
  }

  if (!isHostnameStructurallyValid(parsed.hostname)) {
    return { ok: false, error: "invalid_url" };
  }

  const scheme = parsed.protocol === "https:" ? "https:" : "http:";

  return {
    ok: true,
    value: {
      raw,
      parsed,
      hostname: parsed.hostname,
      registrableDomain: getDomain(parsed.hostname) ?? null,
      scheme,
      port: parsed.port === "" ? null : Number(parsed.port),
      hasCredentials:
        parsed.username.length > 0 || parsed.password.length > 0,
    },
  };
}
