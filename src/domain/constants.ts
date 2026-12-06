/**
 * Shared contract constants.
 *
 * Bump ENGINE_VERSION whenever lexicons, weights, calibration, or scoring
 * templates change. The approved v1 result contract uses engineVersion as the
 * single version for scoring-related behavior; do not add scoringVersion.
 */
export const SCHEMA_VERSION = "1" as const;
export const ENGINE_VERSION = "1.0.0";

/** Request boundaries from spec section 5.3. */
export const MAX_TEXT_CHARS = 20_000;
export const MAX_URL_CHARS = 2_048;

/** Transport defaults shared with server environment parsing. */
export const MAX_BODY_BYTES = 65_536;
export const URL_FETCH_MAX_BYTES = 786_432;

/** Result contract bounds from spec section 5.2. */
export const MAX_URL_HOST_CHARS = 253;
export const MAX_QUOTE_CHARS = 160;
export const MAX_SIGNALS = 12;
export const MAX_EVIDENCE_PER_SIGNAL = 3;
export const MAX_TACTICS = 8;
export const MAX_ACTIONS = 6;
export const MAX_VERIFICATION_STEPS = 5;
export const MAX_REPORT_LINKS = 3;
export const MAX_SCAM_TYPE_HINTS = 3;
