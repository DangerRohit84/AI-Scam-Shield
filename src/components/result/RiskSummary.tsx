import type {
  AnalysisResult,
  ConfidenceLevel,
  RiskLevel,
  ScamType,
} from "@/domain/schemas/result";

const LEVEL_LABELS: Record<RiskLevel, string> = {
  low: "Low risk",
  caution: "Caution",
  high: "High risk",
  critical: "Critical risk",
};

const CONFIDENCE_LABELS: Record<ConfidenceLevel, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

const SCAM_TYPE_LABELS: Record<ScamType, string> = {
  phishing_message: "phishing message",
  fraudulent_website: "fraudulent website",
  fake_offer: "fake offer",
  suspicious_email: "suspicious email",
  social_engineering: "social engineering",
};

function RiskIcon({ level }: { level: RiskLevel }) {
  if (level === "low") {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        width="24"
        height="24"
        className="risk-icon"
      >
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
        <path
          d="M7.5 12.5l3 3 6-6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (level === "caution") {
    return (
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        width="24"
        height="24"
        className="risk-icon"
      >
        <path
          d="M12 3l9.5 17h-19z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 9v5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="17" r="1" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      className="risk-icon"
    >
      <path
        d="M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M12 7.5v6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="17" r="1" fill="currentColor" />
    </svg>
  );
}

export type RiskSummaryProps = {
  result: AnalysisResult;
};

/**
 * Risk label (text + icon), native progress score, confidence rationale, and
 * cautious summary. Severity is never communicated by color alone.
 */
export function RiskSummary({ result }: RiskSummaryProps) {
  const confidenceLabel = CONFIDENCE_LABELS[result.confidence.level];
  const titleById = new Map(
    result.signals.map((signal) => [signal.id, signal.title]),
  );

  return (
    <section className="risk-summary" aria-label="Risk summary">
      <p className={`risk-level risk-level-${result.level}`}>
        <RiskIcon level={result.level} />
        <span>{LEVEL_LABELS[result.level]}</span>
      </p>

      <div className="risk-score">
        <p className="risk-score-text">
          Risk score: <strong>{result.score}</strong> out of 100
        </p>
        <progress
          className={`risk-progress risk-progress-${result.level}`}
          aria-label="Risk score"
          value={result.score}
          max={100}
          aria-valuetext={`Risk score: ${result.score} out of 100`}
        >
          {result.score} out of 100
        </progress>
      </div>

      <p className="risk-confidence">
        <strong>{confidenceLabel} confidence</strong>: {result.confidence.rationale}
      </p>

      <p className="risk-headline">{result.headline}</p>
      <p className="risk-summary-text">{result.summary}</p>

      {result.scamTypeHints.length === 0 ? null : (
        <div className="scam-hints">
          <p className="scam-hints-label">Resembles:</p>
          <ul>
            {result.scamTypeHints.map((hint) => {
              const names = hint.rationaleSignalIds
                .map((signalId) => titleById.get(signalId))
                .filter((title): title is string => title !== undefined);
              return (
                <li key={hint.type}>
                  <strong>{SCAM_TYPE_LABELS[hint.type]}</strong>
                  {names.length === 0
                    ? null
                    : ` — supported by ${names.join("; ")}`}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
