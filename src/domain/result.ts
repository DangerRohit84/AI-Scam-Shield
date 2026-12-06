/**
 * Expected failures are values, not thrown exceptions.
 * Unexpected defects are caught at the route boundary.
 */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

/** Field-level validation messages keyed by dotted schema path. */
export type FieldErrors = Record<string, string[]>;

/** Domain-level expected analysis failures from spec section 6.8. */
export type AnalysisError =
  | { code: "invalid_input"; fieldErrors: FieldErrors }
  | { code: "payload_too_large"; limit: number }
  | { code: "rate_limited"; retryAfterSeconds: number }
  | { code: "internal"; requestId: string };
