import { z } from "zod";

export const apiErrorCodeSchema = z.enum([
  "invalid_input",
  "payload_too_large",
  "unsupported_media_type",
  "method_not_allowed",
  "rate_limited",
  "origin_rejected",
  "internal_error",
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

const fieldErrorsSchema = z.record(
  z.string(),
  z.array(z.string().max(200)),
);

export const apiErrorSchema = z
  .object({
    error: z
      .object({
        code: apiErrorCodeSchema,
        message: z.string().min(1).max(240),
        fieldErrors: fieldErrorsSchema.optional(),
      })
      .strict(),
    requestId: z.string().min(8).max(64),
  })
  .strict();
export type ApiError = z.infer<typeof apiErrorSchema>;
