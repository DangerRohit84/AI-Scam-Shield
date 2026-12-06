import { canonicalizeAssessment } from "../../../src/domain/analysis/canonical";
import { analyzeText } from "../../../src/domain/analysis/engine";
import type { AnalysisResult } from "../../../src/domain/schemas/result";
import type { DeterministicSnapshot } from "../../../src/server/llm/types";

export const PHISHING_TEXT =
  "Your HDFC Bank account will be suspended within 24 hours. Share your OTP and pay the processing fee at http://hdfc-verify.example.com/login. Keep this confidential.";

export function buildResult(text: string = PHISHING_TEXT): AnalysisResult {
  return analyzeText({ kind: "message", text });
}

export function buildSnapshot(
  result: AnalysisResult = buildResult(),
): DeterministicSnapshot {
  return {
    hash: result.meta.deterministicResultHash,
    assessment: canonicalizeAssessment(result),
  };
}

export function markLlmRequested(result: AnalysisResult): AnalysisResult {
  return {
    ...result,
    meta: { ...result.meta, llmRequested: true },
  };
}

export function jsonResponse(
  content: string,
  status = 200,
): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

export function requestedSnapshotHash(snapshot: DeterministicSnapshot): string {
  return snapshot.hash;
}
