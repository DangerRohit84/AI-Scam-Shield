import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  analyzeText,
  analyzeUrlString,
} from "../../src/domain/analysis/engine";
import { deriveLevel } from "../../src/domain/analysis/scoring";
import { parseAnalysisResult } from "../../src/domain/schemas/result";

const INPUT_KINDS = ["message", "email", "offer"] as const;
const SAFE_WORDS = [
  "the",
  "and",
  "hello",
  "today",
  "please",
  "visit",
  "tomorrow",
  "meeting",
  "thanks",
  "regards",
  "project",
  "update",
  "schedule",
  "family",
  "dinner",
] as const;

describe("deterministic analysis engine properties", () => {
  it("neverThrowsAndIsDeterministicForArbitraryText", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (text) => {
        for (const kind of INPUT_KINDS) {
          const first = analyzeText({ kind, text });
          const second = analyzeText({ kind, text });
          expect(second).toEqual(first);
          expect(Number.isInteger(first.score)).toBe(true);
          expect(first.score >= 0 && first.score <= 100).toBe(true);
          expect(first.level).toBe(deriveLevel(first.score));
          expect(first.meta.deterministicResultHash).toMatch(/^[0-9a-f]{64}$/);
          expect(parseAnalysisResult(first).ok).toBe(true);
        }
      }),
      { numRuns: 40 },
    );
  });

  it("neverThrowsAndIsDeterministicForArbitraryUrlStrings", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (url) => {
        const first = analyzeUrlString({ url });
        const second = analyzeUrlString({ url });
        expect(second).toEqual(first);
        expect(first.input.kind).toBe("url");
        expect(first.meta.urlFetch).toEqual({ status: "skipped" });
        expect(parseAnalysisResult(first).ok).toBe(true);
      }),
      { numRuns: 40 },
    );
  });

  it("doesNotTreatLanguageOrGrammarAloneAsHighRisk", () => {
    const safeTextArbitrary = fc
      .array(fc.constantFrom(...SAFE_WORDS), { maxLength: 60 })
      .map((words) => `${words.join(" ")}.`);

    fc.assert(
      fc.property(safeTextArbitrary, (text) => {
        const result = analyzeText({ kind: "message", text });
        expect(result.score).toBeLessThan(60);
        expect(result.level === "low" || result.level === "caution").toBe(
          true,
        );
      }),
      { numRuns: 30 },
    );
  });

  it("keepsDevanagariTextAtNonHighRiskWithoutScamCues", () => {
    const result = analyzeText({
      kind: "message",
      text: "नमस्ते, कल सुबह दस बजे परिवार के साथ नाश्ता करें। धन्यवाद।",
    });
    expect(result.score).toBeLessThan(60);
    expect(result.level === "low" || result.level === "caution").toBe(true);
  });
});
