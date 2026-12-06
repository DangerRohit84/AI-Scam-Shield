import { EvidenceQuote, normalizeEvidence } from "./EvidenceQuote";

import type { Signal, Tactic } from "@/domain/schemas/result";

export type SignalCardProps = {
  signal: Signal;
  tactics: readonly Tactic[];
};

function relatedTactics(signal: Signal, tactics: readonly Tactic[]): Tactic[] {
  return tactics.filter(
    (tactic) =>
      signal.tacticIds.includes(tactic.id) ||
      tactic.signalIds.includes(signal.id),
  );
}

/** One detected signal with severity text, explanation, and safe evidence. */
export function SignalCard({ signal, tactics }: SignalCardProps) {
  const labels = relatedTactics(signal, tactics).map((tactic) => tactic.label);
  const evidence = normalizeEvidence(signal.evidence);

  return (
    <li className="signal-card">
      <h4 className="signal-title">{signal.title}</h4>
      <p className="signal-severity">
        <span className="severity-icon" aria-hidden="true">
          ▲
        </span>{" "}
        Severity {signal.severity} of 5
      </p>
      <p>{signal.explanation}</p>

      <ul className="evidence-list" aria-label={`Evidence for ${signal.title}`}>
        {evidence.map((item, index) => (
          <li key={`${signal.id}-evidence-${index}`}>
            <EvidenceQuote evidence={item} />
          </li>
        ))}
      </ul>

      {labels.length === 0 ? null : (
        <p className="signal-tactics">
          <strong>Related tactics:</strong> {labels.join(", ")}
        </p>
      )}
    </li>
  );
}
