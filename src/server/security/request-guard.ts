import "server-only";

import { randomUUID } from "node:crypto";

import { MAX_BODY_BYTES } from "../../domain/constants";
import type { Result } from "../../domain/result";
import type { ApiError, ApiErrorCode } from "../../domain/schemas/error";

const JSON_MIME = "application/json";

export type AnalyzeGuardOptions = {
  /** Operator limit; may lower the absolute cap but never raise it. */
  readonly maxBodyBytes?: number;
};

function effectiveMaxBodyBytes(requested: number | undefined): number {
  if (
    requested === undefined ||
    !Number.isSafeInteger(requested) ||
    requested < 1
  ) {
    return MAX_BODY_BYTES;
  }

  return Math.min(MAX_BODY_BYTES, requested);
}


type GuardSuccess = {
  requestId: string;
  body: unknown;
  originAllowed: boolean;
};

function errorFor(
  requestId: string,
  code: ApiErrorCode,
  message: string,
  fieldErrors?: Record<string, string[]>,
): ApiError {
  return {
    error: {
      code,
      message,
      ...(fieldErrors === undefined ? {} : { fieldErrors }),
    },
    requestId,
  };
}

function contentTypeAllowed(request: Request): boolean {
  const header = request.headers.get("content-type");
  if (header === null) {
    return false;
  }

  const mime = header.split(";")[0]?.trim().toLowerCase();
  return mime === JSON_MIME;
}

function originAllowed(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (origin === null) {
    return true;
  }

  if (origin === "null") {
    return false;
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  // Behind a proxy, request.url may carry an internal host while the browser
  // sends the public Host header. Trust an explicit same-origin fetch only
  // when the origin host matches that public host.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host =
    forwardedHost === null
      ? request.headers.get("host")
      : forwardedHost.split(",")[0]?.trim() ?? null;
  if (
    secFetchSite === "same-origin" &&
    host !== null &&
    originUrl.host === host
  ) {
    return true;
  }

  try {
    return originUrl.origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

async function readBoundedBody(
  request: Request,
  maxBodyBytes: number,
): Promise<Uint8Array | null> {
  const reader = request.body?.getReader();
  if (reader === undefined) {
    return new Uint8Array(0);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value === undefined) {
        continue;
      }

      total += value.byteLength;
      if (total > maxBodyBytes) {
        await reader.cancel();
        return null;
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
}

/**
 * Validate transport-level request facts before any JSON parsing or analysis.
 * Error messages are fixed and never include request input.
 */
export async function guardAnalyzeRequest(
  request: Request,
  options: AnalyzeGuardOptions = {},
): Promise<Result<GuardSuccess, ApiError>> {
  const requestId = randomUUID();
  const maxBodyBytes = effectiveMaxBodyBytes(options.maxBodyBytes);

  if (request.method !== "POST") {
    return {
      ok: false,
      error: errorFor(
        requestId,
        "method_not_allowed",
        "Use POST for this endpoint.",
      ),
    };
  }

  if (!contentTypeAllowed(request)) {
    return {
      ok: false,
      error: errorFor(
        requestId,
        "unsupported_media_type",
        "Send an application/json request body.",
      ),
    };
  }

  if (!originAllowed(request)) {
    return {
      ok: false,
      error: errorFor(
        requestId,
        "origin_rejected",
        "Requests from another site are not allowed.",
      ),
    };
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const length = Number(declaredLength);
    if (
      Number.isSafeInteger(length) &&
      length >= 0 &&
      length > maxBodyBytes
    ) {
      await request.body?.cancel().catch(() => undefined);
      return {
        ok: false,
        error: errorFor(
          requestId,
          "payload_too_large",
          "Request body is too large.",
        ),
      };
    }
  }

  const bytes = await readBoundedBody(request, maxBodyBytes);

  if (bytes === null) {
    return {
      ok: false,
      error: errorFor(
        requestId,
        "payload_too_large",
        "Request body is too large.",
      ),
    };
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: errorFor(
        requestId,
        "invalid_input",
        "Request body must be valid JSON.",
      ),
    };
  }

  return {
    ok: true,
    value: {
      requestId,
      body: parsed,
      originAllowed: true,
    },
  };
}
