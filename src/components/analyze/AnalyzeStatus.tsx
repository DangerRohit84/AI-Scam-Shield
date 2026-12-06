"use client";

import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import type { AnalysisResult, RiskLevel } from "@/domain/schemas/result";

export type AnalyzePhase = "idle" | "submitting" | "error" | "success";

export type AnalyzeStatusProps = {
  phase: AnalyzePhase;
  errorMessage?: string;
  result?: AnalysisResult;
  onRetry?: () => void;
  onReset?: () => void;
};

const LEVEL_LABELS: Record<RiskLevel, string> = {
  low: "Low risk",
  caution: "Caution",
  high: "High risk",
  critical: "Critical risk",
};

export function AnalyzeStatus({
  phase,
  errorMessage,
  result,
  onRetry,
  onReset,
}: AnalyzeStatusProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (phase === "success") {
      headingRef.current?.focus();
    }
  }, [phase]);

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
    <section className="analysis-ready" aria-labelledby="analysis-ready-title">
      <h2 id="analysis-ready-title" ref={headingRef} tabIndex={-1}>
        Analysis complete
      </h2>
      <p className="analysis-ready-meta">
        Risk level: <strong>{LEVEL_LABELS[result.level]}</strong> ({result.score}
        /100)
      </p>
      <p>{result.headline}</p>
      <p>{result.summary}</p>
      <p className="field-hint">{result.disclaimer}</p>
      {onReset === undefined ? null : (
        <Button type="button" onClick={onReset}>
          Check another input
        </Button>
      )}
    </section>
  );
}
