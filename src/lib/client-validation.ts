import { MAX_TEXT_CHARS, MAX_URL_CHARS } from "@/domain/constants";
import type { FieldErrors, Result } from "@/domain/result";
import type { AnalyzeRequest } from "@/domain/schemas/request";
import { parseAnalyzeRequest } from "@/domain/schemas/request";

export type AnalyzeDraftMode = "message" | "email" | "offer" | "url";

export type AnalyzeDraft = {
  mode: AnalyzeDraftMode;
  text: string;
  url: string;
  aiExplanation: boolean;
};

const TEXT_EMPTY = "Enter a message to analyze.";
const TEXT_TOO_LONG = `Keep the message under ${MAX_TEXT_CHARS.toLocaleString("en-US")} characters.`;
const URL_EMPTY = "Enter a website URL to check.";
const URL_TOO_LONG = `Keep the URL under ${MAX_URL_CHARS.toLocaleString("en-US")} characters.`;
const URL_INVALID = "Enter a full http or https URL.";
const REQUEST_INVALID = "Check the form and try again.";

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (
      (parsed.protocol === "http:" || parsed.protocol === "https:") &&
      parsed.hostname.length > 0 &&
      parsed.username === "" &&
      parsed.password === ""
    );
  } catch {
    return false;
  }
}

function validateUrl(url: string): Result<AnalyzeRequest, FieldErrors> {
  const candidate = url.trim();

  if (candidate.length === 0) {
    return { ok: false, error: { url: [URL_EMPTY] } };
  }
  if (candidate.length > MAX_URL_CHARS) {
    return { ok: false, error: { url: [URL_TOO_LONG] } };
  }
  if (!isHttpUrl(candidate)) {
    return { ok: false, error: { url: [URL_INVALID] } };
  }

  const parsed = parseAnalyzeRequest({
    kind: "url",
    url: candidate,
    aiExplanation: false,
  });

  if (parsed.ok) {
    return parsed;
  }

  return {
    ok: false,
    error: {
      url: parsed.error.url ?? [REQUEST_INVALID],
      ...(parsed.error.request === undefined
        ? {}
        : { request: parsed.error.request }),
    },
  };
}

function validateText(
  mode: Exclude<AnalyzeDraftMode, "url">,
  text: string,
  aiExplanation: boolean,
): Result<AnalyzeRequest, FieldErrors> {
  if (text.trim().length === 0) {
    return { ok: false, error: { text: [TEXT_EMPTY] } };
  }
  if (text.length > MAX_TEXT_CHARS) {
    return { ok: false, error: { text: [TEXT_TOO_LONG] } };
  }

  const parsed = parseAnalyzeRequest({
    kind: "text",
    channel: mode,
    text,
    aiExplanation,
  });

  if (parsed.ok) {
    return parsed;
  }

  return {
    ok: false,
    error: {
      text: parsed.error.text ?? [REQUEST_INVALID],
      ...(parsed.error.request === undefined
        ? {}
        : { request: parsed.error.request }),
    },
  };
}

/**
 * Validate form state with the same request schema as the API, then replace
 * schema wording with short, actionable messages a person can fix.
 */
export function validateAnalyzeDraft(
  draft: AnalyzeDraft,
): Result<AnalyzeRequest, FieldErrors> {
  if (draft.mode === "url") {
    const result = validateUrl(draft.url);

    if (!result.ok) {
      return result;
    }

    return {
      ok: true,
      value: { ...result.value, aiExplanation: draft.aiExplanation },
    };
  }

  return validateText(draft.mode, draft.text, draft.aiExplanation);
}
