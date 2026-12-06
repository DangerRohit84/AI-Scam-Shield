import { sha256Hex } from "../hash";
import type { AnalysisResult } from "../schemas/result";

/**
 * Authoritative assessment fields. Everything a user could rely on for the
 * verdict is included; raw input, timing/fetch metadata, and optional AI
 * wording are deliberately excluded.
 */
export type CanonicalAssessment = Omit<
  AnalysisResult,
  "input" | "meta" | "aiExplanation"
>;

function canonicalValue(value: unknown): string {
  if (value === null) {
    return "null";
  }

  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) {
        throw new Error("Canonical JSON cannot encode a non-finite number");
      }
      return JSON.stringify(value);
    case "string":
      return JSON.stringify(value);
    case "object": {
      if (Array.isArray(value)) {
        return `[${value.map(canonicalValue).join(",")}]`;
      }
      const record = value as Readonly<Record<string, unknown>>;
      const keys = Object.keys(record).sort();
      const fields = keys.map((key) => {
        const fieldValue = record[key];
        if (fieldValue === undefined) {
          throw new Error(`Canonical JSON cannot encode undefined at "${key}"`);
        }
        return `${JSON.stringify(key)}:${canonicalValue(fieldValue)}`;
      });
      return `{${fields.join(",")}}`;
    }
    default:
      throw new Error(`Canonical JSON cannot encode ${typeof value}`);
  }
}

/** Serialize JSON with recursively sorted keys and no insignificant spaces. */
export function canonicalJson(value: unknown): string {
  return canonicalValue(value);
}

/** Extract only the authoritative assessment fields, in contract order. */
export function canonicalizeAssessment(
  result: AnalysisResult,
): CanonicalAssessment {
  return {
    schemaVersion: result.schemaVersion,
    engineVersion: result.engineVersion,
    score: result.score,
    level: result.level,
    confidence: {
      level: result.confidence.level,
      rationale: result.confidence.rationale,
    },
    headline: result.headline,
    summary: result.summary,
    scamTypeHints: result.scamTypeHints,
    signals: result.signals,
    tactics: result.tactics,
    actions: result.actions,
    verificationSteps: result.verificationSteps,
    reportLinks: result.reportLinks,
    disclaimer: result.disclaimer,
  };
}

/**
 * SHA-256 over the canonical assessment. Callers can replace `input`, `meta`,
 * or `aiExplanation` without changing this digest.
 */
export function computeDeterministicResultHash(
  result: AnalysisResult,
): string {
  return sha256Hex(canonicalJson(canonicalizeAssessment(result)));
}
