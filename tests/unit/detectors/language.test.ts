import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("language detector", () => {
  it("zeroWidthCharactersAreDetectedNotStripped", () => {
    const text = "Please verify your acc\u200Bount now.";
    const context = messageContext(text);
    const signals = detectAll(context);
    expect(idsOf(signals)).toContain("lang.zero_width_or_homoglyph");

    const signal = signals.find(
      (candidate) => candidate.id === "lang.zero_width_or_homoglyph",
    );
    expect(
      signal?.evidence.some(
        (evidence) =>
          evidence.kind === "text_span" &&
          evidence.quote.includes("\u200B"),
      ),
    ).toBe(true);

    for (const candidate of signals) {
      expectSignalResolves(context, candidate);
    }
    expect(context.text).toBe(text);
  });

  it("homoglyphCharactersAreDetectedNotStripped", () => {
    const text = "Visit \u0440\u0430\u0443\u0440\u0430l.com to confirm.";
    const context = messageContext(text);
    const signals = detectAll(context);
    expect(idsOf(signals)).toContain("lang.zero_width_or_homoglyph");

    for (const candidate of signals) {
      expectSignalResolves(context, candidate);
    }
    expect(context.text).toBe(text);
  });

  it("obfuscatedSpellingIsDetected", () => {
    const context = messageContext("Please ver1fy your acc0unt.");
    expect(idsOf(detectAll(context))).toContain(
      "lang.obfuscated_spelling",
    );
    for (const signal of detectAll(context)) {
      expectSignalResolves(context, signal);
    }
  });

  it("excessiveCapsAndPunctuationAreWeakSignals", () => {
    const context = messageContext("URGENT!!! VERIFY NOW!!!");
    const signals = detectAll(context);
    expect(idsOf(signals)).toContain(
      "lang.excessive_caps_punctuation",
    );
    for (const signal of signals) {
      expectSignalResolves(context, signal);
    }
  });

  it("grammarCuesNeverFireWithoutAReviewedMatcher", () => {
    const text = "Kindly do the needful and revert back.";
    expect(idsOf(detectAll(messageContext(text)))).not.toContain(
      "lang.grammar_cues",
    );
  });

  it("benignShortTextDoesNotEmitLanguageSignals", () => {
    expect(detectAll(messageContext("Your OTP is 123456."))).toEqual([]);
  });
});
