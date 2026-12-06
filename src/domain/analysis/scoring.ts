import { MAX_SIGNALS } from "../constants";
import { SIGNAL_DEFINITIONS } from "./signal-defs";
import type {
  RiskLevel,
  Signal,
  SignalFamily,
} from "../schemas/result";

type EvidenceItem = Signal["evidence"][number];

export type ScoringConfig = {
  readonly pointsBySignalId: Readonly<Record<string, number>>;
  readonly familyCaps: Readonly<Record<SignalFamily, number>>;
  readonly calibration: ReadonlyArray<{
    readonly raw: number;
    readonly score: number;
  }>;
};

const pointsBySignalId: Record<string, number> = {};
for (const definition of SIGNAL_DEFINITIONS) {
  pointsBySignalId[definition.id] = definition.points;
}

/**
 * Documented v1 scoring values. Calibration anchors were chosen so that a
 * single extreme signal stays in "caution", corroborated families can reach
 * "high", and the maximum raw score maps below 100.
 */
export const SCORING_CONFIG: ScoringConfig = {
  pointsBySignalId,
  familyCaps: {
    url_domain: 35,
    credential_request: 30,
    urgency_pressure: 18,
    financial_lure: 25,
    impersonation: 25,
    manipulation_tactic: 15,
    language_obfuscation: 10,
    offer_anomaly: 20,
  },
  calibration: [
    { raw: 0, score: 0 },
    { raw: 10, score: 14 },
    { raw: 20, score: 27 },
    { raw: 30, score: 40 },
    { raw: 40, score: 52 },
    { raw: 50, score: 63 },
    { raw: 60, score: 73 },
    { raw: 70, score: 82 },
    { raw: 80, score: 89 },
    { raw: 100, score: 96 },
    { raw: 120, score: 100 },
  ],
};

/**
 * Map a raw 0..120 signal total onto the reviewed 0..100 scale. Raw scores
 * at or above the final anchor clamp to the maximum. The mapping is
 * deterministic and piecewise linear with rounded halves.
 */
export function calibrateScore(
  raw: number,
  config: ScoringConfig = SCORING_CONFIG,
): number {
  const anchors = config.calibration;
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  if (first === undefined || last === undefined) {
    return 0;
  }
  if (!Number.isFinite(raw)) {
    return 0;
  }
  if (raw <= first.raw) {
    return first.score;
  }
  if (raw >= last.raw) {
    return last.score;
  }

  for (let index = 1; index < anchors.length; index += 1) {
    const upper = anchors[index];
    const lower = anchors[index - 1];
    if (upper === undefined || lower === undefined) {
      continue;
    }
    if (raw <= upper.raw) {
      const span = upper.raw - lower.raw;
      if (span <= 0) {
        return upper.score;
      }
      const progress = raw - lower.raw;
      return Math.round(lower.score + (progress * (upper.score - lower.score)) / span);
    }
  }

  return last.score;
}

/** Score bands: low 0-29, caution 30-59, high 60-79, critical 80-100. */
export function deriveLevel(score: number): RiskLevel {
  if (!Number.isFinite(score) || score < 30) {
    return "low";
  }
  if (score < 60) {
    return "caution";
  }
  if (score < 80) {
    return "high";
  }
  return "critical";
}

function evidenceKey(evidence: EvidenceItem): string {
  return JSON.stringify(evidence);
}

type SelectionEntry = {
  signal: Signal;
  evidence: EvidenceItem[];
  seen: Set<string>;
};

/**
 * Merge raw detector candidates with the same signal ID (up to three pieces
 * of evidence per signal), keep the more severe variant, then return the
 * strongest signals in deterministic order. IDs are deduplicated so family
 * caps cannot be bypassed by duplicate candidates.
 */
export function selectSignals(
  rawSignals: readonly Signal[],
  max = MAX_SIGNALS,
): Signal[] {
  const entries = new Map<string, SelectionEntry>();

  for (const signal of rawSignals) {
    const existing = entries.get(signal.id);
    if (existing === undefined) {
      const evidence = [...signal.evidence].slice(0, 3);
      entries.set(signal.id, {
        signal: { ...signal, evidence },
        evidence,
        seen: new Set(evidence.map(evidenceKey)),
      });
      continue;
    }

    if (signal.severity > existing.signal.severity) {
      existing.signal = { ...existing.signal, severity: signal.severity };
    }
    for (const item of signal.evidence) {
      if (existing.evidence.length >= 3) {
        break;
      }
      const key = evidenceKey(item);
      if (!existing.seen.has(key)) {
        existing.seen.add(key);
        existing.evidence.push(item);
      }
    }
  }

  const merged = [...entries.values()].map((entry): Signal => ({
    ...entry.signal,
    evidence: entry.evidence,
  }));

  merged.sort((left, right) => {
    if (right.severity !== left.severity) {
      return right.severity - left.severity;
    }
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });

  const limit = Math.max(0, Math.trunc(max));
  return merged.slice(0, limit);
}

/**
 * Sum signal points once per unique signal ID and apply a cap per family so
 * repeating one technique cannot dominate the score.
 */
export function summarizeRawPoints(
  signals: readonly Signal[],
  config: ScoringConfig = SCORING_CONFIG,
): number {
  const seen = new Set<string>();
  const familyTotals = new Map<SignalFamily, number>();

  for (const signal of signals) {
    if (seen.has(signal.id)) {
      continue;
    }
    seen.add(signal.id);
    const points = config.pointsBySignalId[signal.id] ?? 0;
    familyTotals.set(
      signal.family,
      (familyTotals.get(signal.family) ?? 0) + points,
    );
  }

  let total = 0;
  for (const [family, points] of familyTotals) {
    total += Math.min(points, config.familyCaps[family]);
  }

  return Math.max(0, Math.min(120, total));
}
