import type { CanonicalAssessment } from "../../domain/analysis/canonical";
import type { Result } from "../../domain/result";

/** The immutable assessment the AI may reword. */
export type DeterministicSnapshot = {
  hash: string;
  assessment: CanonicalAssessment;
};

/** Validated wording that is still bound to the deterministic hash. */
export type AiWording = {
  text: string;
  basedOnResultHash: string;
};

/** Expected AI failures. Every one of them falls back to deterministic output. */
export type LlmFailure =
  | "not_configured"
  | "over_cap"
  | "timeout"
  | "provider_error"
  | "invalid_output"
  | "hash_mismatch";

/** One optional AI attempt per analysis request. */
export type LlmPort = {
  enhance(
    snapshot: DeterministicSnapshot,
    signal: AbortSignal,
  ): Promise<Result<AiWording, LlmFailure>>;
};
