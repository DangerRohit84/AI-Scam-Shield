import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  SIGNAL_DEFINITIONS,
  getSignalDefinition,
} from "../../../src/domain/analysis/signal-defs";
import type { SignalFamily } from "../../../src/domain/schemas/result";
import { BRAND_DEFINITIONS } from "../../../src/content/brands";
import {
  EN_LEXICON_VERSION,
  EN_PHRASE_GROUPS,
} from "../../../src/content/lexicons/en";
import {
  HINGLISH_LEXICON_VERSION,
  HINGLISH_PHRASE_GROUPS,
} from "../../../src/content/lexicons/hinglish";
import appointmentFixture from "../../fixtures/text/benign-appointment.json";
import newsletterFixture from "../../fixtures/text/benign-newsletter.json";
import receiptFixture from "../../fixtures/text/benign-receipt.json";
import otpFixture from "../../fixtures/text/legitimate-otp-notification.json";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

type BenignFixture = {
  id: string;
  kind: "message";
  language: string;
  text: string;
  expected: {
    signalIds: readonly string[];
    absentFamilies: readonly SignalFamily[];
  };
};

const BENIGN_FIXTURES: readonly BenignFixture[] = [
  appointmentFixture,
  receiptFixture,
  newsletterFixture,
  otpFixture,
] as readonly BenignFixture[];

describe("detector fixtures and reviewed data", () => {
  it("negativeFixturesDoNotEmitFabricatedSignals", () => {
    for (const fixture of BENIGN_FIXTURES) {
      expect(fixture.kind).toBe("message");
      const context = messageContext(fixture.text);
      const signals = detectAll(context);

      expect(signals, fixture.id).toEqual([]);
      for (const family of fixture.expected.absentFamilies) {
        expect(
          signals.some((signal) => signal.family === family),
          fixture.id,
        ).toBe(false);
      }
    }
  });

  it("signalDefinitionsAreStableBoundedAndCrossReferenced", () => {
    const ids = new Set<string>();

    for (const definition of SIGNAL_DEFINITIONS) {
      expect(ids.has(definition.id), definition.id).toBe(false);
      ids.add(definition.id);
      expect(definition.id).toMatch(/^[a-z0-9]+(?:\.[a-z0-9_]+)+$/);
      expect(definition.severity).toBeGreaterThanOrEqual(1);
      expect(definition.severity).toBeLessThanOrEqual(5);
      expect(definition.points).toBeGreaterThan(0);
      expect(definition.points).toBeLessThanOrEqual(18);
      expect(definition.title.length).toBeGreaterThan(0);
      expect(definition.title.length).toBeLessThanOrEqual(80);
      expect(definition.explanation.length).toBeGreaterThan(0);
      expect(definition.explanation.length).toBeLessThanOrEqual(500);
      expect(definition.tacticIds.length).toBeLessThanOrEqual(4);
    }

    for (const definition of SIGNAL_DEFINITIONS) {
      for (const tacticId of definition.tacticIds) {
        expect(ids.has(tacticId), `${definition.id} -> ${tacticId}`).toBe(
          true,
        );
      }
    }
  });

  it("lexiconsAreVersionedDataWithKnownSignals", () => {
    expect(EN_LEXICON_VERSION.length).toBeGreaterThan(0);
    expect(HINGLISH_LEXICON_VERSION.length).toBeGreaterThan(0);

    // Each lexicon must have unique signal groups; the same signal may
    // intentionally appear in both English and Hinglish lexicons.
    for (const groups of [EN_PHRASE_GROUPS, HINGLISH_PHRASE_GROUPS]) {
      const seenGroups = new Set<string>();

      for (const group of groups) {
        const definition = getSignalDefinition(group.signalId);
        expect(seenGroups.has(group.signalId), group.signalId).toBe(false);
        seenGroups.add(group.signalId);

        for (const phrase of group.phrases) {
          expect(phrase).toBe(phrase.trim());
          expect(phrase.length).toBeGreaterThan(2);
          expect(phrase).not.toMatch(/[\u0000-\u001f\u007f-\u009f]/);
          expect(phrase).toBe(phrase.toLowerCase());
        }

        // Grammar/style cues are intentionally unshipped in v1.
        if (definition.id !== "lang.grammar_cues") {
          expect(group.phrases.length, group.signalId).toBeGreaterThan(0);
        }
      }
    }
  });

  it("brandDefinitionsAreSmallLowercaseAndComplete", () => {
    expect(BRAND_DEFINITIONS.length).toBeGreaterThan(0);
    expect(BRAND_DEFINITIONS.length).toBeLessThanOrEqual(24);
    const ids = new Set<string>();

    for (const brand of BRAND_DEFINITIONS) {
      expect(ids.has(brand.id), brand.id).toBe(false);
      ids.add(brand.id);
      expect(brand.displayName.length).toBeGreaterThan(0);
      expect(brand.textTokens.length).toBeGreaterThan(0);
      expect(brand.hostTokens.length).toBeGreaterThan(0);
      expect(brand.officialDomains.length).toBeGreaterThan(0);

      for (const token of brand.textTokens) {
        expect(token).toBe(token.trim().toLowerCase());
        expect(token.length).toBeGreaterThan(1);
      }
      for (const token of brand.hostTokens) {
        expect(token).toBe(token.trim().toLowerCase());
        expect(token.length).toBeGreaterThanOrEqual(3);
        expect(token).toMatch(/^[a-z0-9]+$/);
      }
      for (const domain of brand.officialDomains) {
        expect(domain).toBe(domain.trim().toLowerCase());
        expect(domain).not.toContain("/");
        expect(domain).not.toContain(":");
      }
    }
  });

  it("sameContextProducesSameRawCandidates", () => {
    const context = messageContext(
      "Share your OTP now. Final warning. Pay the processing fee.",
    );
    const first = detectAll(context);
    const second = detectAll(context);

    expect(second).toEqual(first);
    for (const signal of first) {
      expectSignalResolves(context, signal);
    }
    expect(idsOf(first).length).toBeGreaterThan(0);
  });
});
