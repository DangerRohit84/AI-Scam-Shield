import "server-only";

import { URL_FETCH_MAX_BYTES } from "../../domain/constants";
import type { UrlFetchMeta, UrlFetchReason } from "../../domain/schemas/result";
import { resolveAndPin } from "./dns";
import { validateFetchUrl } from "./ip-guard";
import type {
  DnsPort,
  HttpRequest,
  HttpResponse,
  HttpTransport,
  ValidatedFetchUrl,
} from "./types";

const FETCH_TIMEOUT_MS = 4_000;
const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = URL_FETCH_MAX_BYTES;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const ALLOWED_CONTENT_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
  "text/plain",
]);

const TLS_ERROR_PATTERN =
  /(?:CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|DEPTH_ZERO|ERR_SSL)/i;
const TIMEOUT_CODES = new Set([
  "ETIMEDOUT",
  "ESOCKETTIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

/** Header set shared by every request. Never add cookies or authorization. */
export const PUBLIC_FETCH_HEADERS: Readonly<Record<string, string>> =
  Object.freeze({
    "User-Agent": "AI-Scam-Shield/1.0",
    Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
    "Accept-Encoding": "identity",
  });

export type FetchLimits = {
  readonly timeoutMs: number;
  readonly maxBytes: number;
  readonly maxRedirects: number;
};

export type FetchDependencies = {
  dns: DnsPort;
  http: HttpTransport;
  now: () => number;
  /** Runtime limits; omitted fields fall back to the documented defaults. */
  limits?: Partial<FetchLimits>;
};

function resolveFetchLimits(limits: Partial<FetchLimits> | undefined): FetchLimits {
  const timeoutMs = limits?.timeoutMs;
  const maxBytes = limits?.maxBytes;
  const maxRedirects = limits?.maxRedirects;

  return {
    timeoutMs:
      timeoutMs !== undefined &&
      Number.isSafeInteger(timeoutMs) &&
      timeoutMs > 0
        ? timeoutMs
        : FETCH_TIMEOUT_MS,
    maxBytes:
      maxBytes !== undefined && Number.isSafeInteger(maxBytes) && maxBytes > 0
        ? Math.min(URL_FETCH_MAX_BYTES, maxBytes)
        : MAX_RESPONSE_BYTES,
    maxRedirects:
      maxRedirects !== undefined &&
      Number.isSafeInteger(maxRedirects) &&
      maxRedirects >= 0
        ? maxRedirects
        : MAX_REDIRECTS,
  };
}

export type FetchPublicPageResult = {
  meta: UrlFetchMeta;
  page: { html: string; finalUrl: string } | null;
};

function blockedMeta(reason: UrlFetchReason): UrlFetchMeta {
  return { status: "blocked", reason };
}

function failedMeta(
  reason: UrlFetchReason,
  httpStatus?: number,
): UrlFetchMeta {
  const meta: UrlFetchMeta = { status: "failed", reason };

  if (
    httpStatus !== undefined &&
    Number.isInteger(httpStatus) &&
    httpStatus >= 100 &&
    httpStatus <= 599
  ) {
    meta.httpStatus = httpStatus;
  }

  return meta;
}

function timeoutMeta(): UrlFetchMeta {
  return failedMeta("timeout");
}

function headerValue(
  headers: Readonly<Record<string, string>>,
  name: string,
): string | undefined {
  const direct = headers[name];
  if (direct !== undefined) {
    return direct;
  }

  const lowerName = name.toLowerCase();

  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lowerName) {
      return value;
    }
  }

  return undefined;
}

function isAllowedContentType(headers: Readonly<Record<string, string>>): boolean {
  const header = headerValue(headers, "content-type");
  if (header === undefined) {
    return false;
  }

  const mime = header.split(";")[0]?.trim().toLowerCase();
  return mime !== undefined && ALLOWED_CONTENT_TYPES.has(mime);
}

function hasUnsupportedEncoding(
  headers: Readonly<Record<string, string>>,
): boolean {
  const encoding = headerValue(headers, "content-encoding");
  if (encoding === undefined) {
    return false;
  }

  const normalized = encoding.trim().toLowerCase();
  return normalized.length > 0 && normalized !== "identity";
}

function declaresOversizedBody(
  headers: Readonly<Record<string, string>>,
  maxBytes: number,
): boolean {
  const header = headerValue(headers, "content-length");
  if (header === undefined) {
    return false;
  }

  const length = Number(header);
  return Number.isSafeInteger(length) && length > maxBytes;
}

function responseBytes(response: HttpResponse): number {
  const bodyBytes = response.body.byteLength;
  const reported = response.bytesRead;

  if (Number.isSafeInteger(reported) && reported >= 0) {
    return Math.max(bodyBytes, reported);
  }

  return bodyBytes;
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined;
  }

  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function errorName(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return undefined;
  }

  const name = (error as { name?: unknown }).name;
  return typeof name === "string" ? name : undefined;
}

function classifyTransportError(error: unknown): UrlFetchReason {
  const code = errorCode(error);

  if (code !== undefined && TLS_ERROR_PATTERN.test(code)) {
    return "tls_failure";
  }

  if (
    (code !== undefined && TIMEOUT_CODES.has(code)) ||
    errorName(error) === "TimeoutError" ||
    errorName(error) === "AbortError"
  ) {
    return "timeout";
  }

  return "unknown";
}

function buildRequest(
  current: ValidatedFetchUrl,
  signal: AbortSignal,
  address: string,
  maxBytes: number,
): HttpRequest {
  return {
    url: current.url.toString(),
    address,
    hostname: current.hostname,
    signal,
    maxBytes,
    headers: PUBLIC_FETCH_HEADERS,
  };
}

async function followRedirect(
  target: URL,
  current: ValidatedFetchUrl,
  httpStatus: number,
): Promise<
  | { readonly kind: "next"; readonly value: ValidatedFetchUrl }
  | { readonly kind: "result"; readonly value: FetchPublicPageResult }
> {
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return {
      kind: "result",
      value: {
        meta: failedMeta("blocked_scheme", httpStatus),
        page: null,
      },
    };
  }

  if (current.url.protocol === "https:" && target.protocol === "http:") {
    return {
      kind: "result",
      value: {
        meta: failedMeta("redirect_downgrade", httpStatus),
        page: null,
      },
    };
  }

  const next = validateFetchUrl(target.toString());

  if (!next.ok) {
    return {
      kind: "result",
      value: {
        meta:
          next.error === "blocked_scheme"
            ? failedMeta(next.error, httpStatus)
            : blockedMeta(next.error),
        page: null,
      },
    };
  }

  return { kind: "next", value: next.value };
}

/**
 * Fetch one public page with a single DNS lookup per hop, all-answer
 * validation, pinned sockets, manual redirect checks, a total timeout, and a
 * streaming-body cap. Expected failures are metadata, never exceptions.
 */
export async function fetchPublicPage(
  rawUrl: string,
  deps: FetchDependencies,
): Promise<FetchPublicPageResult> {
  const limits = resolveFetchLimits(deps.limits);
  const initial = validateFetchUrl(rawUrl);

  if (!initial.ok) {
    return { meta: blockedMeta(initial.error), page: null };
  }

  const controller = new AbortController();
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectAborted: ((error: Error) => void) | undefined;
  let deadline = 0;

  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAborted = reject;
  });

  const onAbort = (): void => {
    rejectAborted?.(new Error("fetch aborted"));
  };

  controller.signal.addEventListener("abort", onAbort, { once: true });

  const race = <T>(promise: Promise<T>): Promise<T> =>
    Promise.race([promise, aborted]);

  try {
    const startedAt = deps.now();
    deadline = startedAt + limits.timeoutMs;

    const armTimer = (): void => {
      const remaining = Math.max(0, deadline - deps.now());
      timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, remaining);
    };

    armTimer();

    let current = initial.value;
    let redirects = 0;

    for (;;) {
      if (
        timedOut ||
        controller.signal.aborted ||
        deps.now() >= deadline
      ) {
        return { meta: timeoutMeta(), page: null };
      }

      const pinned = await race(
        resolveAndPin(current.hostname, deps.dns),
      );

      if (timedOut || controller.signal.aborted) {
        return { meta: timeoutMeta(), page: null };
      }

      if (!pinned.ok) {
        return {
          meta:
            pinned.error === "blocked_private_address"
              ? blockedMeta(pinned.error)
              : failedMeta(pinned.error),
          page: null,
        };
      }

      if (deps.now() >= deadline) {
        return { meta: timeoutMeta(), page: null };
      }

      const response = await race(
        deps.http.request(
          buildRequest(
            current,
            controller.signal,
            pinned.value.address.address,
            limits.maxBytes,
          ),
        ),
      );

      if (timedOut || controller.signal.aborted) {
        return { meta: timeoutMeta(), page: null };
      }

      const httpStatus = response.status;
      const bytesRead = responseBytes(response);

      if (
        !Number.isInteger(httpStatus) ||
        httpStatus < 100 ||
        httpStatus > 599
      ) {
        return { meta: failedMeta("unknown"), page: null };
      }

      if (REDIRECT_STATUSES.has(httpStatus)) {
        if (redirects >= limits.maxRedirects) {
          return {
            meta: failedMeta("redirect_limit", httpStatus),
            page: null,
          };
        }

        const location = headerValue(response.headers, "location")?.trim();

        if (location === undefined || location.length === 0) {
          return {
            meta: failedMeta("http_error", httpStatus),
            page: null,
          };
        }

        let target: URL;
        try {
          target = new URL(location, current.url);
        } catch {
          return {
            meta: failedMeta("unknown", httpStatus),
            page: null,
          };
        }

        const redirect = await followRedirect(target, current, httpStatus);

        if (redirect.kind === "result") {
          return redirect.value;
        }

        redirects += 1;
        current = redirect.value;
        continue;
      }

      if (httpStatus < 200 || httpStatus >= 300) {
        return {
          meta: failedMeta("http_error", httpStatus),
          page: null,
        };
      }

      if (bytesRead > limits.maxBytes) {
        return {
          meta: failedMeta("too_large", httpStatus),
          page: null,
        };
      }

      if (declaresOversizedBody(response.headers, limits.maxBytes)) {
        return {
          meta: failedMeta("too_large", httpStatus),
          page: null,
        };
      }

      if (hasUnsupportedEncoding(response.headers)) {
        return {
          meta: failedMeta("unsupported_encoding", httpStatus),
          page: null,
        };
      }

      if (!isAllowedContentType(response.headers)) {
        return {
          meta: failedMeta("unsupported_content_type", httpStatus),
          page: null,
        };
      }

      return {
        meta: {
          status: "success",
          httpStatus,
          bytesRead,
        },
        page: {
          html: response.body.toString("utf8"),
          finalUrl: current.url.toString(),
        },
      };
    }
  } catch (error) {
    if (timedOut || controller.signal.aborted) {
      return { meta: timeoutMeta(), page: null };
    }

    return {
      meta: failedMeta(classifyTransportError(error)),
      page: null,
    };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }

    controller.signal.removeEventListener("abort", onAbort);
  }
}
