import { describe, expect, it } from "vitest";

import {
  analyzeText,
  analyzeUrlString,
} from "../../src/domain/analysis/engine";
import { parseAnalysisResult } from "../../src/domain/schemas/result";
import type { AnalysisResult } from "../../src/domain/schemas/result";
import benignCases from "../fixtures/corpus/benign.json";
import emailCases from "../fixtures/corpus/email.json";
import offerCases from "../fixtures/corpus/offer.json";
import phishingCases from "../fixtures/corpus/phishing.json";
import socialCases from "../fixtures/corpus/social.json";
import urlCases from "../fixtures/corpus/url.json";

type ExpectedBand = {
  readonly minScore: number;
  readonly maxScore: number;
  readonly requiredSignalIds: readonly string[];
};

type TextCase = {
  readonly id: string;
  readonly category: string;
  readonly kind: "message" | "email" | "offer";
  readonly text: string;
  readonly expected: ExpectedBand;
};

type UrlCase = {
  readonly id: string;
  readonly category: "url";
  readonly kind: "url";
  readonly url: string;
  readonly expected: ExpectedBand;
};

type CorpusCase = TextCase | UrlCase;

type Suite = {
  readonly name: string;
  readonly cases: readonly CorpusCase[];
};

const SUITES: readonly Suite[] = [
  {
    name: "phishing",
    cases: phishingCases as unknown as readonly CorpusCase[],
  },
  {
    name: "email",
    cases: emailCases as unknown as readonly CorpusCase[],
  },
  {
    name: "offer",
    cases: offerCases as unknown as readonly CorpusCase[],
  },
  {
    name: "social",
    cases: socialCases as unknown as readonly CorpusCase[],
  },
  {
    name: "url",
    cases: urlCases as unknown as readonly CorpusCase[],
  },
  {
    name: "benign",
    cases: benignCases as unknown as readonly CorpusCase[],
  },
];

function analyze(corpusCase: CorpusCase): AnalysisResult {
  if (corpusCase.kind === "url") {
    return analyzeUrlString({ url: corpusCase.url });
  }
  return analyzeText({ kind: corpusCase.kind, text: corpusCase.text });
}

describe("golden corpus", () => {
  for (const suite of SUITES) {
    it(`${suite.name}CorpusMeetsDocumentedBands`, () => {
      expect(suite.cases.length).toBeGreaterThanOrEqual(8);
      expect(suite.cases.length).toBeLessThanOrEqual(12);

      const seenIds = new Set<string>();
      for (const corpusCase of suite.cases) {
        expect(seenIds.has(corpusCase.id), corpusCase.id).toBe(false);
        seenIds.add(corpusCase.id);

        expect(corpusCase.category).toBe(suite.name);
        expect(corpusCase.expected.minScore).toBeGreaterThanOrEqual(0);
        expect(corpusCase.expected.maxScore).toBeLessThanOrEqual(100);
        expect(corpusCase.expected.minScore).toBeLessThanOrEqual(
          corpusCase.expected.maxScore,
        );

        const result = analyze(corpusCase);
        const parsed = parseAnalysisResult(result);
        expect(parsed.ok, `${corpusCase.id}: ${parsed.ok ? "" : parsed.error.join("; ")}`).toBe(
          true,
        );

        expect(result.input.kind, corpusCase.id).toBe(corpusCase.kind);
        if (corpusCase.kind === "url") {
          expect(result.input.urlHost, corpusCase.id).toBeDefined();
        } else {
          expect(result.input.characterCount, corpusCase.id).toBe(
            corpusCase.text.length,
          );
        }

        expect(result.score, corpusCase.id).toBeGreaterThanOrEqual(
          corpusCase.expected.minScore,
        );
        expect(result.score, corpusCase.id).toBeLessThanOrEqual(
          corpusCase.expected.maxScore,
        );

        const signalIds = new Set(result.signals.map((signal) => signal.id));
        expect(signalIds.size, corpusCase.id).toBe(result.signals.length);
        for (const requiredId of corpusCase.expected.requiredSignalIds) {
          expect(signalIds.has(requiredId), `${corpusCase.id} -> ${requiredId}`).toBe(
            true,
          );
        }

        if (corpusCase.expected.minScore >= 60) {
          expect(
            result.level === "high" || result.level === "critical",
            corpusCase.id,
          ).toBe(true);
        } else if (corpusCase.expected.maxScore <= 29) {
          expect(result.level, corpusCase.id).toBe("low");
        } else {
          expect(result.level, corpusCase.id).toBe("caution");
        }
      }
    });
  }
});
