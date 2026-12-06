import { trimToQuoteSpan } from "../../parsing/text";
import type { TextSpan } from "../../parsing/text";
import type { Signal } from "../../schemas/result";
import { getSignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";
import { buildEvidence, pushSignal } from "./shared";

const ZERO_WIDTH_PATTERN = /[\u200B\u200C\u200D\uFEFF\u2060]/g;
const SCRIPT_TOKEN_PATTERN =
  /[A-Za-z0-9\u0370-\u03FF\u0400-\u04FF]+/g;
const LATIN_LETTER_PATTERN = /[A-Za-z]/;
const CONFUSABLE_SCRIPT_PATTERN = /[\u0370-\u03FF\u0400-\u04FF]/;
const TOKEN_CHARACTER_PATTERN =
  /[A-Za-z0-9\u0370-\u03FF\u0400-\u04FF]/;

/**
 * Reviewed leetspeak spellings only. Every branch requires a real
 * substitution, so normal words such as "payment", "account", and "verify"
 * never match.
 */
const OBFUSCATED_PATTERN =
  /\b(?:ver1fy|v3rify|verif1cation|ver1fication|acc0unt|4ccount|p@ssw0rd|p@ssword|passw0rd|pa55word|p4ssword|p@55w0rd|urg3nt|cl1ck|s3cure|s3cur3|l0gin|l0g1n|p@yment|paym3nt|p4yment|upd4te|updat3|inf0rmation|1nformation|d3tails|det4ils)\b/gi;
const CAPS_PATTERN = /\b[A-Z]{6,}\b/g;
const PUNCTUATION_PATTERN = /[!?]{3,}/g;

function expandToToken(text: string, index: number): TextSpan | null {
  let start = index;
  while (
    start > 0 &&
    TOKEN_CHARACTER_PATTERN.test(text.charAt(start - 1))
  ) {
    start -= 1;
  }

  let end = index + 1;
  while (end < text.length && TOKEN_CHARACTER_PATTERN.test(text.charAt(end))) {
    end += 1;
  }

  return trimToQuoteSpan(text, start, end);
}

function spanAtMatch(
  text: string,
  match: RegExpMatchArray,
): TextSpan | null {
  const index = match.index;
  if (index === undefined) {
    return null;
  }
  return trimToQuoteSpan(text, index, index + match[0].length);
}

/**
 * Language/obfuscation family. Characters are detected in place and never
 * stripped or normalized; every evidence item resolves to the original input.
 */
export function detectLanguage(context: DetectionContext): Signal[] {
  const signals: Signal[] = [];
  const confusableDefinition = getSignalDefinition(
    "lang.zero_width_or_homoglyph",
  );
  const seenConfusableSpans = new Set<string>();

  for (const match of context.text.matchAll(ZERO_WIDTH_PATTERN)) {
    const index = match.index;
    if (index === undefined) {
      continue;
    }

    const span =
      expandToToken(context.text, index) ??
      trimToQuoteSpan(context.text, index, index + 1);
    if (span === null) {
      continue;
    }

    const key = `${span.start}:${span.end}`;
    if (!seenConfusableSpans.has(key)) {
      seenConfusableSpans.add(key);
      pushSignal(
        signals,
        confusableDefinition,
        buildEvidence(context, span),
      );
    }
  }

  for (const match of context.text.matchAll(SCRIPT_TOKEN_PATTERN)) {
    const token = match[0];
    if (
      !LATIN_LETTER_PATTERN.test(token) ||
      !CONFUSABLE_SCRIPT_PATTERN.test(token)
    ) {
      continue;
    }

    const span = spanAtMatch(context.text, match);
    if (span === null) {
      continue;
    }

    const key = `${span.start}:${span.end}`;
    if (!seenConfusableSpans.has(key)) {
      seenConfusableSpans.add(key);
      pushSignal(
        signals,
        confusableDefinition,
        buildEvidence(context, span),
      );
    }
  }

  const obfuscatedDefinition = getSignalDefinition(
    "lang.obfuscated_spelling",
  );
  for (const match of context.text.matchAll(OBFUSCATED_PATTERN)) {
    const span = spanAtMatch(context.text, match);
    if (span !== null) {
      pushSignal(
        signals,
        obfuscatedDefinition,
        buildEvidence(context, span),
      );
    }
  }

  const styleDefinition = getSignalDefinition(
    "lang.excessive_caps_punctuation",
  );
  for (const pattern of [CAPS_PATTERN, PUNCTUATION_PATTERN]) {
    for (const match of context.text.matchAll(pattern)) {
      const span = spanAtMatch(context.text, match);
      if (span !== null) {
        pushSignal(signals, styleDefinition, buildEvidence(context, span));
      }
    }
  }

  return signals;
}
