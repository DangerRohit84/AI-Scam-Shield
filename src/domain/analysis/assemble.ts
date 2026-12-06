import { ENGINE_VERSION, SCHEMA_VERSION } from "../constants";
import { parseAnalysisResult } from "../schemas/result";
import type { AnalysisResult } from "../schemas/result";
import { computeDeterministicResultHash } from "./canonical";
import { deriveLevel } from "./scoring";

export type AssembleInput = {
  readonly input: AnalysisResult["input"];
  readonly score: number;
  readonly confidence: AnalysisResult["confidence"];
  readonly headline: string;
  readonly summary: string;
  readonly scamTypeHints: AnalysisResult["scamTypeHints"];
  readonly signals: AnalysisResult["signals"];
  readonly tactics: AnalysisResult["tactics"];
  readonly actions: AnalysisResult["actions"];
  readonly verificationSteps: AnalysisResult["verificationSteps"];
  readonly reportLinks: AnalysisResult["reportLinks"];
  readonly disclaimer: string;
  readonly urlFetch: AnalysisResult["meta"]["urlFetch"];
};

const EMPTY_HASH = "0".repeat(64);

/**
 * Assemble the authoritative result, attach the deterministic hash, and
 * validate the contract. A validation failure is an engine bug, so it throws
 * instead of leaking a partial result to callers.
 */
export function assembleResult(input: AssembleInput): AnalysisResult {
  const provisional: AnalysisResult = {
    schemaVersion: SCHEMA_VERSION,
    engineVersion: ENGINE_VERSION,
    input: input.input,
    score: input.score,
    level: deriveLevel(input.score),
    confidence: input.confidence,
    headline: input.headline,
    summary: input.summary,
    scamTypeHints: input.scamTypeHints,
    signals: input.signals,
    tactics: input.tactics,
    actions: input.actions,
    verificationSteps: input.verificationSteps,
    reportLinks: input.reportLinks,
    disclaimer: input.disclaimer,
    meta: {
      durationMs: 0,
      urlFetch: input.urlFetch,
      llmRequested: false,
      deterministicResultHash: EMPTY_HASH,
    },
  };

  const deterministicResultHash =
    computeDeterministicResultHash(provisional);
  const candidate: AnalysisResult = {
    ...provisional,
    meta: { ...provisional.meta, deterministicResultHash },
  };

  const parsed = parseAnalysisResult(candidate);
  if (!parsed.ok) {
    throw new Error(
      `Assembled analysis result failed validation: ${parsed.error.join("; ")}`,
    );
  }

  return parsed.value;
}
