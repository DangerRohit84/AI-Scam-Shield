"use client";

import { ResultView } from "@/components/result/ResultView";
import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import type { AnalysisResult } from "@/domain/schemas/result";

export type AnalyzePhase = "idle" | "submitting" | "error" | "success";

export type AnalyzeStatusProps = {
  phase: AnalyzePhase;
  errorMessage?: string;
  result?: AnalysisResult;
  onRetry?: () => void;
  onReset?: () => void;
};

export function AnalyzeStatus({
  phase,
  errorMessage,
  result,
  onRetry,
  onReset,
}: AnalyzeStatusProps) {
  if (phase === "submitting") {
    // The submit button carries the live busy announcement; this copy is
    // visual only so assistive technology hears one status, not two.
    return (
      <p className="status-message status-info" aria-hidden="true">
        Analyzing your submission...
      </p>
    );
  }

  if (phase === "error") {
    return (
      <div className="analyze-status">
        <StatusMessage tone="error">
          {errorMessage ??
            "Could not analyze this input. Check your connection and try again."}
        </StatusMessage>
        {onRetry === undefined ? null : (
          <Button type="button" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    );
  }

  if (phase !== "success" || result === undefined) {
    return null;
  }

  return (
    <ResultView
      result={result}
      onReset={onReset ?? (() => undefined)}
    />
  );
}
