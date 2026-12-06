import { describe, expect, it } from "vitest";

import {
  SCORING_CONFIG,
  calibrateScore,
  deriveLevel,
  selectSignals,
  summarizeRawPoints,
} from "../../src/domain/analysis/scoring";
import { getSignalDefinition } from "../../src/domain/analysis/signal-defs";
import type {
  Signal,
  SignalFamily,
} from "../../src/domain/schemas/result";

const QUOTE = "risk pattern";

function makeSignal(
  id: string,
  family: SignalFamily,
  severity: number,
  quote = QUOTE,
): Signal {
  const definition = getSignalDefinition(id);
  return {
    id,
    family,
    severity,
    title: definition.title,
    explanation: definition.explanation,
    evidence: [
      {
        kind: "text_span",
        source: "input",
        start: 0,
        end: quote.length,
        quote,
      },
    ],
    tacticIds: [...definition.tacticIds],
  };
}

describe("scoring", () => {
  it("calibrationBoundariesAndMonotonicity", () => {
    const expected: readonly (readonly [number, number])[] = [
      [0, 0],
      [10, 14],
      [20, 27],
      [30, 40],
      [40, 52],
      [50, 63],
      [60, 73],
      [70, 82],
      [80, 89],
      [100, 96],
      [120, 100],
    ];

    for (const [raw, score] of expected) {
      expect(calibrateScore(raw), `raw ${raw}`).toBe(score);
    }

    expect(calibrateScore(500)).toBe(100);
    expect(calibrateScore(-10)).toBe(0);

    let previous = 0;
    for (let raw = 0; raw <= 200; raw += 1) {
      const score = calibrateScore(raw);
      expect(score).toBeGreaterThanOrEqual(previous);
      expect(Number.isInteger(score)).toBe(true);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
      previous = score;
    }

    expect(SCORING_CONFIG.calibration.length).toBeGreaterThan(1);
    expect(SCORING_CONFIG.familyCaps.url_domain).toBe(35);
    expect(SCORING_CONFIG.familyCaps.credential_request).toBe(30);
    expect(SCORING_CONFIG.familyCaps.language_obfuscation).toBe(10);
  });

  it("levelBandsAreExact", () => {
    expect(deriveLevel(0)).toBe("low");
    expect(deriveLevel(29)).toBe("low");
    expect(deriveLevel(30)).toBe("caution");
    expect(deriveLevel(59)).toBe("caution");
    expect(deriveLevel(60)).toBe("high");
    expect(deriveLevel(79)).toBe("high");
    expect(deriveLevel(80)).toBe("critical");
    expect(deriveLevel(100)).toBe("critical");
    expect(deriveLevel(101)).toBe("critical");
    expect(deriveLevel(-1)).toBe("low");
  });

  it("familyCapsAndStableSelection", () => {
    const urlSignals = [
      makeSignal("url.lookalike_domain", "url_domain", 5, "a"),
      makeSignal("url.punycode_host", "url_domain", 4, "b"),
      makeSignal("url.ip_literal", "url_domain", 4, "c"),
      makeSignal("url.http_not_https", "url_domain", 3, "d"),
    ];
    const urlPoints = summarizeRawPoints(urlSignals, SCORING_CONFIG);
    expect(urlPoints).toBe(35);

    const repeatedCredential = [
      makeSignal("credential.otp_request", "credential_request", 5, "a"),
      makeSignal("credential.otp_request", "credential_request", 5, "b"),
      makeSignal("credential.password_request", "credential_request", 5, "c"),
      makeSignal("credential.card_details", "credential_request", 5, "d"),
    ];
    expect(summarizeRawPoints(repeatedCredential, SCORING_CONFIG)).toBe(30);

    const mixed = [
      makeSignal("url.lookalike_domain", "url_domain", 5, "a"),
      makeSignal("credential.otp_request", "credential_request", 5, "b"),
      makeSignal("urgency.suspension_threat", "urgency_pressure", 4, "c"),
      makeSignal("financial.upfront_fee", "financial_lure", 5, "d"),
      makeSignal("impersonation.digital_arrest", "impersonation", 5, "e"),
      makeSignal("tactic.secrecy", "manipulation_tactic", 4, "f"),
      makeSignal("lang.obfuscated_spelling", "language_obfuscation", 3, "g"),
      makeSignal("offer.pay_to_claim", "offer_anomaly", 4, "h"),
      makeSignal("url.shortener", "url_domain", 3, "i"),
      makeSignal("credential.verify_account", "credential_request", 3, "j"),
      makeSignal("urgency.act_now", "urgency_pressure", 3, "k"),
      makeSignal("offer.unrealistic_reward", "offer_anomaly", 4, "l"),
    ];
    const selected = selectSignals(mixed, 12);

    expect(selected.length).toBe(12);
    expect(new Set(selected.map((signal) => signal.family)).size).toBeGreaterThan(
      1,
    );
    for (let index = 1; index < selected.length; index += 1) {
      const previous = selected[index - 1];
      const current = selected[index];
      expect(previous).toBeDefined();
      expect(current).toBeDefined();
      if (previous === undefined || current === undefined) {
        continue;
      }
      expect(previous.severity).toBeGreaterThanOrEqual(current.severity);
      if (previous.severity === current.severity) {
        expect(previous.id <= current.id).toBe(true);
      }
    }

    // Repeated candidates for one signal ID merge into a single selection and
    // never inflate points.
    const duplicate = [
      makeSignal("credential.otp_request", "credential_request", 5, "aa"),
      makeSignal("credential.otp_request", "credential_request", 5, "bb"),
      makeSignal("credential.otp_request", "credential_request", 5, "cc"),
      makeSignal("credential.otp_request", "credential_request", 5, "dd"),
    ];
    const merged = selectSignals(duplicate, 12);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.evidence).toHaveLength(3);
    expect(summarizeRawPoints(duplicate, SCORING_CONFIG)).toBe(18);

    expect(selectSignals(mixed, 0)).toEqual([]);
  });
});
