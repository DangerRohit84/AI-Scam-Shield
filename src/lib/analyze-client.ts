import type { Result } from "@/domain/result";
import { apiErrorSchema, type ApiError } from "@/domain/schemas/error";
import type { AnalyzeRequest } from "@/domain/schemas/request";
import {
  parseAnalysisResult,
  type AnalysisResult,
} from "@/domain/schemas/result";

const ANALYZE_ENDPOINT = "/api/analyze";
const CLIENT_REQUEST_ID = "client-error";

function clientError(message: string): ApiError {
  return {
    error: { code: "internal_error", message },
    requestId: CLIENT_REQUEST_ID,
  };
}

function fallbackMessage(status: number): string {
  if (status === 429) {
    return "Too many requests. Try again shortly.";
  }
  if (status === 413) {
    return "That input is too large. Shorten it and try again.";
  }
  if (status === 415) {
    return "The request format was not accepted. Reload and try again.";
  }
  return "The server could not complete the analysis. Try again.";
}

/**
 * One same-origin POST. Transport and contract failures are returned as
 * values so the form can keep the user's input and offer a retry.
 */
export async function postAnalyze(
  request: AnalyzeRequest,
  signal: AbortSignal,
): Promise<Result<AnalysisResult, ApiError>> {
  let response: Response;

  try {
    response = await fetch(ANALYZE_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(request),
      credentials: "same-origin",
      signal,
    });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }

    return {
      ok: false,
      error: clientError(
        "Could not reach the server. Check your connection and try again.",
      ),
    };
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      error: clientError(
        "The server returned an unexpected response. Try again.",
      ),
    };
  }

  if (!response.ok) {
    const parsedError = apiErrorSchema.safeParse(payload);

    if (parsedError.success) {
      return { ok: false, error: parsedError.data };
    }

    const code = response.status === 429 ? "rate_limited" : "internal_error";
    return {
      ok: false,
      error: {
        error: { code, message: fallbackMessage(response.status) },
        requestId: CLIENT_REQUEST_ID,
      },
    };
  }

  const parsedResult = parseAnalysisResult(payload);

  if (!parsedResult.ok) {
    return {
      ok: false,
      error: clientError(
        "The server returned an unexpected result. Try again.",
      ),
    };
  }

  return { ok: true, value: parsedResult.value };
}
