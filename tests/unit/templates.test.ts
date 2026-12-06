import { describe, expect, it } from "vitest";

import {
  renderDisclaimer,
  renderHeadline,
  renderSignalExplanation,
  renderSummary,
} from "../../src/domain/analysis/templates";
import {
  buildTactics,
  deriveScamTypeHints,
} from "../../src/domain/analysis/explain";
import { getSignalDefinition } from "../../src/domain/analysis/signal-defs";
import { SIGNAL_DEFINITIONS } from "../../src/domain/analysis/signal-defs";
import {
  ACTION_TEMPLATES,
  DISCLAIMER,
  VERIFICATION_TEMPLATES,
} from "../../src/content/copy";
import type {
  InputKind,
  RiskLevel,
  Signal,
} from "../../src/domain/schemas/result";

const FORBIDDEN_PATTERNS: readonly RegExp[] = [
  /definitely a scam/i,
  /\bsafe\b/i,
  /\d+\s*%/,
  /guaranteed (?:safe|legitimate)/i,
  /you should (?:invest|sue|pay)/i,
  /we recommend/i,
];

function expectClean(value: string, label: string): void {
  for (const pattern of FORBIDDEN_PATTERNS) {
    expect(value, `${label} matched ${pattern}`).not.toMatch(pattern);
  }
}

function signalFromDefinition(index: number): Signal {
  const definition = SIGNAL_DEFINITIONS[index];
  if (definition === undefined) {
    throw new Error(`missing definition ${index}`);
  }
  return {
    id: definition.id,
    family: definition.family,
    severity: definition.severity,
    title: definition.title,
    explanation: definition.explanation,
    evidence: [
      {
        kind: "text_span",
        source: "input",
        start: 0,
        end: 6,
        quote: "quote!",
      },
    ],
    tacticIds: [...definition.tacticIds],
  };
}

describe("templates and static copy", () => {
  it("templatesRespectLengthsAndAvoidUnsupportedClaims", () => {
    const levels: readonly RiskLevel[] = [
      "low",
      "caution",
      "high",
      "critical",
    ];
    const kinds: readonly InputKind[] = ["message", "email", "offer", "url"];
    const signals: readonly Signal[] = [
      signalFromDefinition(0),
      signalFromDefinition(10),
      signalFromDefinition(15),
    ];

    for (const level of levels) {
      for (const kind of kinds) {
        const headline = renderHeadline(level, signals, kind);
        const summary = renderSummary(level, 72, signals, kind);
        expect(headline.length).toBeGreaterThan(0);
        expect(headline.length).toBeLessThanOrEqual(160);
        expect(summary.length).toBeGreaterThan(0);
        expect(summary.length).toBeLessThanOrEqual(600);
        expectClean(headline, "headline");
        expectClean(summary, "summary");
        expect(renderHeadline(level, signals, kind)).toBe(headline);
        expect(renderSummary(level, 72, signals, kind)).toBe(summary);
      }
    }

    const disclaimer = renderDisclaimer();
    expect(disclaimer.length).toBeGreaterThan(0);
    expect(disclaimer.length).toBeLessThanOrEqual(400);
    expect(disclaimer).toContain("not legal or financial advice");
    expectClean(disclaimer, "disclaimer");
    expect(renderDisclaimer()).toBe(disclaimer);
    expect(renderDisclaimer()).toBe(DISCLAIMER);

    for (const definition of SIGNAL_DEFINITIONS) {
      const signal: Signal = {
        id: definition.id,
        family: definition.family,
        severity: definition.severity,
        title: definition.title,
        explanation: definition.explanation,
        evidence: [
          {
            kind: "text_span",
            source: "input",
            start: 0,
            end: 6,
            quote: "quote!",
          },
        ],
        tacticIds: [...definition.tacticIds],
      };
      const explanation = renderSignalExplanation(signal);
      expect(explanation.length).toBeGreaterThan(0);
      expect(explanation.length).toBeLessThanOrEqual(500);
      expectClean(explanation, definition.id);
    }

    // Static copy is bounded and never makes absolute claims.
    for (const template of ACTION_TEMPLATES) {
      expect(template.id.length).toBeLessThanOrEqual(64);
      expect(template.title.length).toBeGreaterThan(0);
      expect(template.title.length).toBeLessThanOrEqual(90);
      expect(template.detail.length).toBeGreaterThan(0);
      expect(template.detail.length).toBeLessThanOrEqual(400);
      expect(template.priority).toBeGreaterThanOrEqual(1);
      expect(template.priority).toBeLessThanOrEqual(5);
      expectClean(`${template.title} ${template.detail}`, template.id);
    }

    for (const template of VERIFICATION_TEMPLATES) {
      expect(template.id.length).toBeLessThanOrEqual(64);
      expect(template.title.length).toBeGreaterThan(0);
      expect(template.title.length).toBeLessThanOrEqual(90);
      expect(template.detail.length).toBeGreaterThan(0);
      expect(template.detail.length).toBeLessThanOrEqual(400);
      expect((template.safetyNote ?? "").length).toBeLessThanOrEqual(240);
      expectClean(
        `${template.title} ${template.detail} ${template.safetyNote ?? ""}`,
        template.id,
      );
    }

    // No template uses "definitely", fabricated precision, or an accusation.
    const joined = [
      ...levels.map((level) => renderHeadline(level, signals, "message")),
      renderDisclaimer(),
      ...ACTION_TEMPLATES.map((template) => template.detail),
      ...VERIFICATION_TEMPLATES.map((template) => template.detail),
    ].join(" ");
    expect(joined).not.toMatch(/definitely/i);
    expect(joined).not.toMatch(/\bsafe\b/i);
    expect(joined).not.toMatch(/\d+\s*%/);
    expect(
      getSignalDefinition("credential.otp_request").title.length,
    ).toBeLessThanOrEqual(80);

    // Explanation helpers only reference provided signal IDs and stay within
    // result-contract bounds.
    const explanationSignals: readonly Signal[] = [
      signalFromDefinition(9),
      signalFromDefinition(19),
      signalFromDefinition(23),
      signalFromDefinition(28),
      signalFromDefinition(39),
    ];
    const signalIds = new Set(explanationSignals.map((signal) => signal.id));

    const tactics = buildTactics(explanationSignals);
    expect(tactics.length).toBeGreaterThan(0);
    expect(tactics.length).toBeLessThanOrEqual(8);
    for (const tactic of tactics) {
      expect(tactic.label.length).toBeLessThanOrEqual(60);
      expect(tactic.description.length).toBeLessThanOrEqual(300);
      expect(tactic.signalIds.length).toBeGreaterThanOrEqual(1);
      expect(tactic.signalIds.length).toBeLessThanOrEqual(6);
      for (const signalId of tactic.signalIds) {
        expect(signalIds.has(signalId)).toBe(true);
      }
    }

    for (const kind of kinds) {
      const hints = deriveScamTypeHints(explanationSignals, kind);
      expect(hints.length).toBeLessThanOrEqual(3);
      for (const hint of hints) {
        expect(hint.rationaleSignalIds.length).toBeGreaterThanOrEqual(1);
        expect(hint.rationaleSignalIds.length).toBeLessThanOrEqual(4);
        for (const signalId of hint.rationaleSignalIds) {
          expect(signalIds.has(signalId)).toBe(true);
        }
      }
    }
  });
});
