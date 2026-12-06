import { describe, expect, it } from "vitest";

import { selectActions } from "../../src/domain/analysis/actions";
import { canonicalJson } from "../../src/domain/analysis/canonical";
import {
  buildEvidence,
  buildUrlPartEvidence,
} from "../../src/domain/analysis/detectors/shared";
import {
  calibrateScore,
  SCORING_CONFIG,
  selectSignals,
  summarizeRawPoints,
} from "../../src/domain/analysis/scoring";
import { getSignalDefinition } from "../../src/domain/analysis/signal-defs";
import {
  renderSignalExplanation,
  renderSummary,
} from "../../src/domain/analysis/templates";
import type {
  Signal,
  SignalFamily,
} from "../../src/domain/schemas/result";
import { emailContext, messageContext } from "./detectors/test-context";

const QUOTE = "quote!";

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

describe("analysis edge branches", () => {
  it("canonical JSON rejects values it cannot encode", () => {
    expect(canonicalJson(true)).toBe("true");
    expect(canonicalJson(false)).toBe("false");
    expect(() => canonicalJson(Number.NaN)).toThrow(/non-finite/u);
    expect(() => canonicalJson({ missing: undefined })).toThrow(/undefined/u);
    expect(() => canonicalJson(Symbol("value"))).toThrow(/symbol/u);
  });

  it("calibration returns zero for empty or non-finite configs", () => {
    const empty = {
      ...SCORING_CONFIG,
      calibration: [] as const,
    };
    expect(calibrateScore(10, empty)).toBe(0);
    expect(calibrateScore(Number.NaN)).toBe(0);

    const sparse = {
      ...SCORING_CONFIG,
      calibration: [
        { raw: 0, score: 0 },
        undefined,
        { raw: 10, score: 10 },
      ] as unknown as (typeof SCORING_CONFIG)["calibration"],
    };
    expect(calibrateScore(5, sparse)).toBe(10);
  });

  it("selection keeps the more severe duplicate and ignores unknown points", () => {
    const low = makeSignal("credential.otp_request", "credential_request", 2);
    const high = makeSignal("credential.otp_request", "credential_request", 5);
    expect(selectSignals([low, high])[0]?.severity).toBe(5);

    const unknown: Signal = {
      ...low,
      id: "unknown.signal",
      family: "url_domain",
    };
    expect(summarizeRawPoints([unknown])).toBe(0);
  });

  it("templates cap long explanations and skip blank duplicate titles", () => {
    const base = makeSignal("credential.otp_request", "credential_request", 5);
    const long = {
      ...base,
      explanation: `${"A".repeat(499)}\u{1f600}`,
    };
    const explanation = renderSignalExplanation(long);
    expect(explanation.length).toBeLessThanOrEqual(500);
    expect(explanation.isWellFormed()).toBe(true);

    const blank = { ...base, title: "   " };
    const duplicate = { ...base, title: "Same title" };
    const summary = renderSummary("low", 50, [blank, duplicate, duplicate], "message");
    expect(summary).toContain("Reviewed patterns: Same title.");
  });

  it("known signal lookup rejects unknown ids", () => {
    expect(() => getSignalDefinition("unknown.signal")).toThrow(/Unknown/u);
  });

  it("evidence builders reject empty, control, and inverted spans", () => {
    const email = emailContext(
      "Return-Path: <bounce@example.com>\r\n\r\nBody",
    );
    const returnPath = email.email?.returnPath;
    if (returnPath === null || returnPath === undefined) {
      throw new Error("expected return path");
    }

    expect(
      buildEvidence(email, {
        start: returnPath.start,
        end: returnPath.end,
        quote: returnPath.address,
      }),
    ).toMatchObject({ kind: "email_header", field: "return_path" });

    expect(
      buildEvidence(email, {
        start: returnPath.start,
        end: returnPath.start + 1,
        quote: " ",
      }),
    ).toBeNull();

    const message = messageContext("hello\u0000world");
    expect(
      buildEvidence(message, {
        start: 0,
        end: message.text.length,
        quote: message.text,
      }),
    ).toBeNull();

    const longContext = messageContext(
      `https://example.com/${"a".repeat(400)}`,
    );
    const longUrl = longContext.urls[0];
    if (longUrl === undefined) {
      throw new Error("expected URL");
    }
    const capped = buildUrlPartEvidence(longContext, longUrl, "full");
    expect(capped?.kind).toBe("url_part");
    if (capped?.kind === "url_part") {
      expect(capped.value.length).toBeLessThanOrEqual(300);
    }

    expect(
      buildUrlPartEvidence(
        longContext,
        { ...longUrl, start: 5, end: 5 },
        "full",
      ),
    ).toBeNull();
    expect(
      buildUrlPartEvidence(
        { ...messageContext(" "), urls: [{ ...longUrl, start: 0, end: 1 }] },
        { ...longUrl, start: 0, end: 1 },
        "full",
      ),
    ).toBeNull();
  });

  it("action ordering is stable for a single template", () => {
    const actions = selectActions("low", [], "message");
    expect(actions.length).toBeGreaterThan(0);
  });
});
