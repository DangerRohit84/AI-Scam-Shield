import type { Signal } from "../../schemas/result";
import { getSignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";
import {
  detectPhraseFamily,
  detectPhraseSignals,
  findBoundedTextSpans,
  phrasesForSignal,
} from "./shared";

const THREAT_CUE_WINDOW = 80;

/**
 * Reviewed threat/loss cues used to require a real deadline threat rather than
 * treating every benign "within 24 hours" appointment reminder as pressure.
 */
const THREAT_CUES = [
  "suspend",
  "suspended",
  "suspension",
  "block",
  "blocked",
  "close",
  "closed",
  "deactivate",
  "deactivated",
  "frozen",
  "freeze",
  "terminate",
  "terminated",
  "lose",
  "lost",
  "arrest",
  "arrested",
  "legal action",
  "penalty",
  "fine",
  "fined",
  "cancel",
  "cancelled",
  "canceled",
  "restrict",
  "restricted",
  "disabled",
  "lock",
  "locked",
  "revoke",
  "revoked",
  "consequences",
  "warning",
  "action will be taken",
];

function detectDeadlineThreats(context: DetectionContext): Signal[] {
  const definition = getSignalDefinition("urgency.deadline_threat");
  const candidates = detectPhraseSignals(
    context,
    definition,
    phrasesForSignal(definition.id),
  );
  const threatSpans = findBoundedTextSpans(context.text, THREAT_CUES);
  const signals: Signal[] = [];

  for (const candidate of candidates) {
    const evidence = candidate.evidence[0];
    if (evidence === undefined || evidence.kind === "page_excerpt") {
      continue;
    }

    const hasNearbyThreat = threatSpans.some(
      (span) =>
        span.start >= evidence.start - THREAT_CUE_WINDOW &&
        span.start <= evidence.end + THREAT_CUE_WINDOW,
    );
    if (hasNearbyThreat) {
      signals.push(candidate);
    }
  }

  return signals;
}

/** Urgency/pressure family, with deadline pressure requiring a nearby threat. */
export function detectUrgency(context: DetectionContext): Signal[] {
  const signals = detectPhraseFamily(
    context,
    "urgency_pressure",
    (definition) => definition.id !== "urgency.deadline_threat",
  );

  signals.push(...detectDeadlineThreats(context));
  return signals;
}
