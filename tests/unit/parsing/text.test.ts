import { describe, expect, it } from "vitest";

import { findTextSpans } from "../../../src/domain/parsing/text";
import type { TextSpan } from "../../../src/domain/parsing/text";
import { parseUrlInput } from "../../../src/domain/parsing/url";
import { parseAnalyzeRequest } from "../../../src/domain/schemas/request";

function firstSpan(spans: readonly TextSpan[]): TextSpan {
  const [span] = spans;
  if (span === undefined) {
    throw new Error("expected at least one span");
  }
  return span;
}

function expectSpansResolve(
  text: string,
  spans: readonly TextSpan[],
): void {
  for (const span of spans) {
    expect(span.start).toBeGreaterThanOrEqual(0);
    expect(span.end).toBeGreaterThan(span.start);
    expect(span.end).toBeLessThanOrEqual(text.length);
    expect(span.quote.length).toBeLessThanOrEqual(160);
    expect(text.slice(span.start, span.end)).toBe(span.quote);
  }
}

describe("text spans", () => {
  it("textSpanOffsetsUseOriginalInputAndPreserveZeroWidthCharacters", () => {
    const zeroWidthText = "Please verify your OTP\u200B code within 10 minutes.";
    const zeroWidthSpans = findTextSpans(zeroWidthText, ["otp\u200b code"]);

    expect(zeroWidthSpans).toHaveLength(1);
    const zeroWidthSpan = firstSpan(zeroWidthSpans);
    expect(zeroWidthSpan.quote).toBe("OTP\u200B code");
    expect(zeroWidthSpan.quote).toContain("\u200B");
    expect(
      zeroWidthText.slice(zeroWidthSpan.start, zeroWidthSpan.end),
    ).toBe(zeroWidthSpan.quote);
    expectSpansResolve(zeroWidthText, zeroWidthSpans);

    // The documented trimming rule excludes surrounding whitespace but
    // never changes characters inside the original match.
    const paddedText = "Please act urgent now.";
    const paddedSpans = findTextSpans(paddedText, [" act urgent "]);
    expect(paddedSpans).toHaveLength(1);
    const paddedSpan = firstSpan(paddedSpans);
    expect(paddedSpan.quote).toBe("act urgent");
    expect(paddedText.slice(paddedSpan.start, paddedSpan.end)).toBe(
      paddedSpan.quote,
    );
    expectSpansResolve(paddedText, paddedSpans);

    // Whitespace exposed by the quote cap is trimmed as well.
    const spacedMatch = `a${" ".repeat(200)}b`;
    const spacedSpan = firstSpan(findTextSpans(spacedMatch, [spacedMatch]));
    expect(spacedSpan.quote).toBe("a");
    expect(spacedMatch.slice(spacedSpan.start, spacedSpan.end)).toBe(
      spacedSpan.quote,
    );

    // Long matches are capped at the 160-character quote bound.
    const longMatch = "a".repeat(200);
    const longText = `prefix ${longMatch} suffix`;
    const cappedSpans = findTextSpans(longText, [longMatch]);
    const cappedSpan = firstSpan(cappedSpans);
    expect(cappedSpan.quote).toHaveLength(160);
    expect(longText.slice(cappedSpan.start, cappedSpan.end)).toBe(
      cappedSpan.quote,
    );

    // Matches without evidence after trimming are dropped; duplicates are
    // reported once; empty inputs never throw.
    expect(findTextSpans("", ["otp"])).toEqual([]);
    expect(findTextSpans("otp", [])).toEqual([]);
    expect(findTextSpans("otp", [""])).toEqual([]);
    expect(findTextSpans("   ", ["   "])).toEqual([]);
    expect(findTextSpans("OTP here", ["OTP", "otp"])).toHaveLength(1);
    expect(findTextSpans("nothing here", ["otp"])).toEqual([]);

    // Length-changing Unicode case mappings must not shift offsets.
    const dottedCapitalText = "İİİ OTP";
    const dottedCapitalSpan = firstSpan(
      findTextSpans(dottedCapitalText, ["otp"]),
    );
    expect(
      dottedCapitalText.slice(
        dottedCapitalSpan.start,
        dottedCapitalSpan.end,
      ),
    ).toBe("OTP");

    // Overlapping phrases with the same start are ordered by end offset.
    const overlapping = findTextSpans("OTP request", [
      "OTP request",
      "OTP",
    ]);
    expect(overlapping).toHaveLength(2);
    expect(overlapping.map((span) => span.quote)).toEqual([
      "OTP",
      "OTP request",
    ]);
    expect(overlapping[0]?.start).toBe(overlapping[1]?.start);
  });

  it("unicodeAndOversizedInputPreserveOffsets", () => {
    const seed =
      "कृपया OTP साझा करें. 您好，请分享验证码. یہ کوڈ شیئر کریں. 😀 ";
    const text = seed
      .repeat(Math.ceil(20_000 / seed.length))
      .slice(0, 20_000);
    expect(text).toHaveLength(20_000);

    const spans = findTextSpans(text, ["otp", "验证码", "کوڈ"]);
    expect(spans.length).toBeGreaterThan(0);
    expectSpansResolve(text, spans);

    // A surrogate pair is never split when the quote is capped.
    const emojiText = `a${"😀".repeat(100)}`;
    const emojiSpan = firstSpan(findTextSpans(emojiText, [emojiText]));
    expect(emojiSpan.quote.length).toBeLessThanOrEqual(160);
    expect(emojiText.slice(emojiSpan.start, emojiSpan.end)).toBe(
      emojiSpan.quote,
    );

    const validUrlLength = 2_048;
    const longUrl = `https://example.com/${"a".repeat(
      validUrlLength - "https://example.com/".length,
    )}`;
    expect(longUrl).toHaveLength(validUrlLength);
    const parsedLongUrl = parseUrlInput(longUrl);
    expect(parsedLongUrl.ok).toBe(true);

    const oversizedText = parseAnalyzeRequest({
      kind: "text",
      channel: "message",
      text: "a".repeat(20_001),
      aiExplanation: false,
    });
    expect(oversizedText.ok).toBe(false);
    if (!oversizedText.ok) {
      expect(oversizedText.error.text?.length ?? 0).toBeGreaterThan(0);
    }

    const oversizedUrl = parseUrlInput(
      `https://example.com/${"a".repeat(
        2_049 - "https://example.com/".length,
      )}`,
    );
    expect(oversizedUrl).toEqual({ ok: false, error: "too_long" });
  });
});
