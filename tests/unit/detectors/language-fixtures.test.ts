import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import type { DetectionContext } from "../../../src/domain/analysis/types";
import hinglishFixtures from "../../fixtures/language/hinglish.json";
import {
  expectSignalResolves,
  messageContext,
} from "./test-context";

type HinglishFixture = {
  id: string;
  language: string;
  text: string;
  expectedSignalIds: readonly string[];
};

const fixtures = hinglishFixtures as readonly HinglishFixture[];

describe("hinglish language fixtures", () => {
  it("hinglishFixturesFireCredentialSignalWithoutLanguagePenalty", () => {
    for (const fixture of fixtures) {
      expect(fixture.language).toBe("hinglish");
      const context: DetectionContext = messageContext(fixture.text);
      const signals = detectAll(context);
      const ids = signals.map((signal) => signal.id);

      for (const expectedId of fixture.expectedSignalIds) {
        expect(ids, fixture.id).toContain(expectedId);
      }

      // Hinglish phrases are evidence-bearing scam context, never a language
      // or grammar penalty.
      expect(
        signals.some(
          (signal) => signal.family === "language_obfuscation",
        ),
        fixture.id,
      ).toBe(false);

      for (const signal of signals) {
        expectSignalResolves(context, signal);
      }

      expect(context.text).toBe(fixture.text);
    }
  });
});
