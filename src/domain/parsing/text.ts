import { MAX_QUOTE_CHARS } from "../constants";

/** Evidence span whose offsets always index the original input string. */
export type TextSpan = {
  start: number;
  end: number;
  quote: string;
};

const WHITESPACE_PATTERN = /\s/;

/**
 * Documented evidence trimming rule (spec §5.4 invariant 3):
 *
 * - Offsets always index the original `text`. Matching may use a helper copy,
 *   but evidence never uses that copy.
 * - Leading and trailing whitespace inside a raw match is excluded.
 * - A span is capped at `MAX_QUOTE_CHARS` (160) UTF-16 code units so the
 *   result contract's quote bound always holds. A cap never splits a
 *   surrogate pair; trailing whitespace exposed by the cap is trimmed too.
 * - No other normalization happens: case, diacritics, zero-width characters,
 *   and homoglyphs are preserved exactly as typed. Obfuscation detection is a
 *   detector concern, not a parser concern.
 * - `quote` is always exactly `text.slice(start, end)`.
 *
 * Returns `null` when the trimmed span is empty.
 */
export function trimToQuoteSpan(
  text: string,
  start: number,
  end: number,
): TextSpan | null {
  let safeStart = Math.max(0, Math.min(start, text.length));
  let safeEnd = Math.max(safeStart, Math.min(end, text.length));

  while (
    safeStart < safeEnd &&
    WHITESPACE_PATTERN.test(text.charAt(safeStart))
  ) {
    safeStart += 1;
  }
  while (safeEnd > safeStart && WHITESPACE_PATTERN.test(text.charAt(safeEnd - 1))) {
    safeEnd -= 1;
  }

  const limit = safeStart + MAX_QUOTE_CHARS;
  if (safeEnd > limit) {
    safeEnd = limit;
    if (
      safeEnd < text.length &&
      isHighSurrogate(text.charCodeAt(safeEnd - 1)) &&
      isLowSurrogate(text.charCodeAt(safeEnd))
    ) {
      safeEnd -= 1;
    }
    while (
      safeEnd > safeStart &&
      WHITESPACE_PATTERN.test(text.charAt(safeEnd - 1))
    ) {
      safeEnd -= 1;
    }
  }

  if (safeStart >= safeEnd) {
    return null;
  }

  return {
    start: safeStart,
    end: safeEnd,
    quote: text.slice(safeStart, safeEnd),
  };
}

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function isLowSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}

/**
 * Lowercase a string while keeping one UTF-16 code unit per source code unit.
 * A few Unicode case mappings change length (for example "İ"); those
 * characters are left untouched rather than shifting every later offset.
 */
function toOffsetPreservingLowerCase(value: string): string {
  let result = "";

  for (const character of value) {
    const lower = character.toLowerCase();
    result += lower.length === character.length ? lower : character;
  }

  return result;
}

/**
 * Find literal phrase occurrences without altering the original text.
 *
 * Matching is case-insensitive on an offset-preserving helper copy. Results
 * are deduplicated by span, sorted by start offset, and never overlap for a
 * single phrase. Each returned span obeys the trimming rule above.
 */
export function findTextSpans(
  text: string,
  phrases: readonly string[],
): TextSpan[] {
  if (text.length === 0 || phrases.length === 0) {
    return [];
  }

  const haystack = toOffsetPreservingLowerCase(text);
  const spans: TextSpan[] = [];
  const seen = new Set<string>();

  for (const phrase of phrases) {
    if (phrase.length === 0) {
      continue;
    }

    const needle = toOffsetPreservingLowerCase(phrase);
    let fromIndex = 0;

    while (fromIndex <= haystack.length - needle.length) {
      const matchIndex = haystack.indexOf(needle, fromIndex);
      if (matchIndex === -1) {
        break;
      }

      const span = trimToQuoteSpan(text, matchIndex, matchIndex + needle.length);
      if (span !== null) {
        const key = `${span.start}:${span.end}`;
        if (!seen.has(key)) {
          seen.add(key);
          spans.push(span);
        }
      }

      fromIndex = matchIndex + needle.length;
    }
  }

  spans.sort((left, right) => left.start - right.start || left.end - right.end);
  return spans;
}
