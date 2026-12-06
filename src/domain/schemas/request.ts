import { z } from "zod";

import { MAX_TEXT_CHARS, MAX_URL_CHARS } from "../constants";
import type { FieldErrors, Result } from "../result";

const MAX_FIELD_ERROR_CHARS = 200;

export type AnalyzeRequestLimits = {
  readonly maxTextChars: number;
  readonly maxUrlChars: number;
};

/**
 * Environment limits may lower a contract maximum but never raise it. Invalid
 * or missing values fall back to the absolute cap.
 */
function boundedLimit(requested: number | undefined, absolute: number): number {
  if (
    requested === undefined ||
    !Number.isSafeInteger(requested) ||
    requested < 1
  ) {
    return absolute;
  }

  return Math.min(absolute, requested);
}

function analyzeRequestSchemaFor(
  limits: Partial<AnalyzeRequestLimits> | undefined,
) {
  const maxTextChars = boundedLimit(limits?.maxTextChars, MAX_TEXT_CHARS);
  const maxUrlChars = boundedLimit(limits?.maxUrlChars, MAX_URL_CHARS);

  const analyzeTextRequestSchema = z
    .object({
      kind: z.literal("text"),
      channel: z.enum(["message", "email", "offer"]),
      text: z.string().min(1).max(maxTextChars),
      aiExplanation: z.boolean().default(false),
    })
    .strict();

  const analyzeUrlRequestSchema = z
    .object({
      kind: z.literal("url"),
      url: z.string().min(1).max(maxUrlChars),
      aiExplanation: z.boolean().default(false),
    })
    .strict();

  return z.discriminatedUnion("kind", [
    analyzeTextRequestSchema,
    analyzeUrlRequestSchema,
  ]);
}

export const analyzeRequestSchema = analyzeRequestSchemaFor(undefined);

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

function safeFieldErrorMessage(message: string): string {
  if (message.length <= MAX_FIELD_ERROR_CHARS) {
    return message;
  }

  return `${message.slice(0, MAX_FIELD_ERROR_CHARS - 3)}...`;
}

/**
 * Validate an untrusted analyze payload without throwing.
 * Zod issue paths become dotted keys; root issues use "request".
 *
 * Pass the runtime `limits` so operator-configured caps below the absolute
 * contract maxima are enforced; values above them are clamped.
 */
export function parseAnalyzeRequest(
  value: unknown,
  limits?: Partial<AnalyzeRequestLimits>,
): Result<AnalyzeRequest, FieldErrors> {
  const parsed = analyzeRequestSchemaFor(limits).safeParse(value);

  if (parsed.success) {
    return { ok: true, value: parsed.data };
  }

  const fieldErrors: FieldErrors = {};

  for (const issue of parsed.error.issues) {
    const key =
      issue.path.length === 0
        ? "request"
        : issue.path.map((part) => String(part)).join(".");
    const messages = (fieldErrors[key] ??= []);
    messages.push(safeFieldErrorMessage(issue.message));
  }

  return { ok: false, error: fieldErrors };
}
