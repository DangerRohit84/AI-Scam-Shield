"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/Button";
import { StatusMessage } from "@/components/ui/StatusMessage";
import { MAX_SIGNALS } from "@/domain/constants";
import type {
  AnalysisResult,
  Signal,
  UrlFetchMeta,
} from "@/domain/schemas/result";

import { ActionList } from "./ActionList";
import { ReportLinks } from "./ReportLinks";
import { RiskSummary } from "./RiskSummary";
import { SignalCard } from "./SignalCard";
import { VerificationList } from "./VerificationList";

export type ResultViewProps = {
  result: AnalysisResult;
  onReset: () => void;
};

function orderedSignals(signals: readonly Signal[]): Signal[] {
  return [...signals]
    .sort((left, right) => {
      if (left.severity !== right.severity) {
        return right.severity - left.severity;
      }
      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
    })
    .slice(0, MAX_SIGNALS);
}

function UrlFetchNotice({ fetchMeta }: { fetchMeta: UrlFetchMeta }) {
  if (fetchMeta.status !== "blocked" && fetchMeta.status !== "failed") {
    return null;
  }

  const blocked = fetchMeta.status === "blocked";

  return (
    <section className="url-fetch-notice" aria-labelledby="url-fetch-heading">
      <h3 id="url-fetch-heading">
        {blocked ? "We did not open this link" : "We could not retrieve the page"}
      </h3>
      <p>
        {blocked
          ? "The address matches a destination this tool will not fetch. The assessment below uses the link text and domain only, so it cannot confirm what the page contains."
          : "The site may be unavailable, slow, or blocking automated checks. The assessment below uses the link text and domain only, so it cannot confirm what the page contains."}
      </p>
      <p className="field-hint">
        A link that was not opened is not a judgement about the site. Treat the
        result as limited evidence and verify independently.
      </p>
    </section>
  );
}

function AiWording({ result }: { result: AnalysisResult }) {
  const explanation = result.aiExplanation;

  if (!result.meta.llmRequested || explanation === undefined) {
    return null;
  }

  return (
    <section className="result-section ai-wording" aria-labelledby="ai-heading">
      <h3 id="ai-heading">AI-assisted wording</h3>
      <p className="field-hint">
        Requested before this scan. The deterministic assessment above remains
        authoritative and the AI wording cannot change it.
      </p>
      {explanation.status === "used" ? (
        <p>{explanation.text}</p>
      ) : (
        <StatusMessage tone="info">{explanation.note}</StatusMessage>
      )}
    </section>
  );
}

/**
 * Full result view. Every untrusted string renders as React text; user URLs
 * never become anchors and only allowlisted report destinations are links.
 */
export function ResultView({ result, onReset }: ResultViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const signals = orderedSignals(result.signals);

  useEffect(() => {
    const heading = headingRef.current;
    if (!heading) {
      return;
    }

    heading.focus({ preventScroll: true });
    if (typeof heading.scrollIntoView === "function") {
      const reducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      heading.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  }, [result]);

  return (
    <section
      className={`result-view result-view-${result.level}`}
      aria-labelledby="result-heading"
    >
      <h2 id="result-heading" ref={headingRef} tabIndex={-1}>
        Your risk assessment
      </h2>

      <RiskSummary result={result} />
      <UrlFetchNotice fetchMeta={result.meta.urlFetch} />
      <ActionList actions={result.actions} />
      <VerificationList steps={result.verificationSteps} />

      <section className="result-section" aria-labelledby="signals-heading">
        <h3 id="signals-heading">Why this looks risky</h3>
        {signals.length === 0 ? (
          <p>No individual scam signals were found in this check.</p>
        ) : (
          <details className="signals-details" open>
            <summary className="signals-toggle">
              {signals.length} {signals.length === 1 ? "signal" : "signals"}{" "}
              found in this check
            </summary>
            <ol className="signal-list">
              {signals.map((signal) => (
                <SignalCard
                  key={signal.id}
                  signal={signal}
                  tactics={result.tactics}
                />
              ))}
            </ol>
          </details>
        )}
      </section>

      <ReportLinks links={result.reportLinks} />
      <AiWording result={result} />

      <p className="result-disclaimer">{result.disclaimer}</p>

      <div className="result-actions">
        <Button type="button" onClick={onReset}>
          Check another item
        </Button>
        <Link href="/prevention">Open prevention center</Link>
        <Link href="/quiz">Try the quiz</Link>
      </div>
    </section>
  );
}
