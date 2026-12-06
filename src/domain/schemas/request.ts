import { z } from "zod";

import { MAX_TEXT_CHARS, MAX_URL_CHARS } from "../constants";
import type { FieldErrors, Result } from "../result";

const MAX_FIELD_ERROR_CHARS = 200;

const analyzeTextRequestSchema = z
  .object({
    kind: z.literal("text"),
    channel: z.enum(["message", "email", "offer"]),
    text: z.string().min(1).max(MAX_TEXT_CHARS),
    aiExplanation: z.boolean().default(false),
  })
  .strict();

const analyzeUrlRequestSchema = z
  .object({
    kind: z.literal("url"),
    url: z.string().min(1).max(MAX_URL_CHARS),
    aiExplanation: z.boolean().default(false),
  })
  .strict();

export const analyzeRequestSchema = z.discriminatedUnion("kind", [
  analyzeTextRequestSchema,
  analyzeUrlRequestSchema,
]);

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
 */
export function parseAnalyzeRequest(
  value: unknown,
): Result<AnalyzeRequest, FieldErrors> {
  const parsed = analyzeRequestSchema.safeParse(value);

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
