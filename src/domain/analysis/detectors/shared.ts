import { EN_PHRASE_GROUPS } from "../../../content/lexicons/en";
import { HINGLISH_PHRASE_GROUPS } from "../../../content/lexicons/hinglish";
import type { ExtractedUrl } from "../../parsing/url";
import { findTextSpans, trimToQuoteSpan } from "../../parsing/text";
import type { TextSpan } from "../../parsing/text";
import type {
  Evidence,
  Signal,
  SignalFamily,
} from "../../schemas/result";
import { SIGNAL_DEFINITIONS } from "../signal-defs";
import type { SignalDefinition } from "../signal-defs";
import type { DetectionContext } from "../types";

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f-\u009f]/;
const CONTROL_CHARACTER_GLOBAL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/g;
const WHITESPACE_RUN_PATTERN = /\s+/g;
const WORD_CHARACTER_PATTERN = /[A-Za-z0-9_]/;
const NEGATION_PREFIX_PATTERN =
  /(?:never|not|don't|do not|no need to|no|without)\s+(?:\w+\s+){0,1}$/;
const MAX_URL_EVIDENCE_VALUE = 300;

type EmailHeaderField = "from" | "reply_to" | "return_path" | "subject";

export type UrlPartField =
  | "full"
  | "scheme"
  | "host"
  | "registrable_domain"
  | "path"
  | "query";

/**
 * Combine the reviewed lexicons by signal ID. Both files remain pure data;
 * this lookup is the only executable glue.
 */
const PHRASES_BY_SIGNAL_ID: ReadonlyMap<string, readonly string[]> = (() => {
  const phrasesBySignalId = new Map<string, string[]>();

  for (const group of [...EN_PHRASE_GROUPS, ...HINGLISH_PHRASE_GROUPS]) {
    const existing = phrasesBySignalId.get(group.signalId);
    if (existing === undefined) {
      phrasesBySignalId.set(group.signalId, [...group.phrases]);
    } else {
      existing.push(...group.phrases);
    }
  }

  return phrasesBySignalId;
})();

export function phrasesForSignal(signalId: string): readonly string[] {
  return PHRASES_BY_SIGNAL_ID.get(signalId) ?? [];
}

/** Replace control characters and collapse whitespace for display quotes. */
export function sanitizeEvidenceQuote(value: string): string {
  return value
    .replace(CONTROL_CHARACTER_GLOBAL_PATTERN, " ")
    .replace(WHITESPACE_RUN_PATTERN, " ")
    .trim();
}

function isHighSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xd800 && codeUnit <= 0xdbff;
}

function isLowSurrogate(codeUnit: number): boolean {
  return codeUnit >= 0xdc00 && codeUnit <= 0xdfff;
}

function hasWordBoundary(text: string, span: TextSpan): boolean {
  const before = span.start > 0 ? text.charAt(span.start - 1) : "";
  const after = span.end < text.length ? text.charAt(span.end) : "";

  if (before !== "" && WORD_CHARACTER_PATTERN.test(before)) {
    return false;
  }
  if (after !== "" && WORD_CHARACTER_PATTERN.test(after)) {
    return false;
  }
  return true;
}

export function findBoundedTextSpans(
  text: string,
  phrases: readonly string[],
): TextSpan[] {
  return findTextSpans(text, phrases).filter((span) =>
    hasWordBoundary(text, span),
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Match multi-word phrases across folded header whitespace (for example a
 * subject folded with CRLF plus a space). The regex only joins reviewed
 * literal words with `\s+`; offsets still come from the original string.
 */
function findFoldedPhraseSpans(
  text: string,
  phrases: readonly string[],
): TextSpan[] {
  const spans: TextSpan[] = [];
  const seen = new Set<string>();

  for (const phrase of phrases) {
    const words = phrase.split(/\s+/).filter((word) => word.length > 0);
    if (words.length < 2) {
      continue;
    }

    const pattern = new RegExp(words.map(escapeRegExp).join("\\s+"), "gi");
    for (const match of text.matchAll(pattern)) {
      const index = match.index;
      if (index === undefined) {
        continue;
      }

      const span = trimToQuoteSpan(text, index, index + match[0].length);
      if (span === null || !hasWordBoundary(text, span)) {
        continue;
      }

      const key = `${span.start}:${span.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        spans.push(span);
      }
    }
  }

  spans.sort(
    (left, right) => left.start - right.start || left.end - right.end,
  );
  return spans;
}

function findSubjectPhraseSpans(
  context: DetectionContext,
  phrases: readonly string[],
): TextSpan[] {
  const subject = context.email?.subject ?? null;
  if (subject === null) {
    return [];
  }

  return findFoldedPhraseSpans(subject.value, phrases).map((span) => {
    const start = subject.start + span.start;
    const end = subject.start + span.end;
    return {
      start,
      end,
      quote: context.text.slice(start, end),
    };
  });
}

function mergeSpans(groups: readonly (readonly TextSpan[])[]): TextSpan[] {
  const seen = new Set<string>();
  const merged: TextSpan[] = [];

  for (const group of groups) {
    for (const span of group) {
      const key = `${span.start}:${span.end}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(span);
      }
    }
  }

  merged.sort(
    (left, right) => left.start - right.start || left.end - right.end,
  );
  return merged;
}

function headerFieldForSpan(
  context: DetectionContext,
  span: TextSpan,
): EmailHeaderField | null {
  const email = context.email;
  if (email === null) {
    return null;
  }

  const subject = email.subject;
  if (
    subject !== null &&
    span.start >= subject.start &&
    span.end <= subject.end
  ) {
    return "subject";
  }

  const from = email.from;
  if (from !== null && span.start >= from.start && span.end <= from.end) {
    return "from";
  }

  const replyTo = email.replyTo;
  if (
    replyTo !== null &&
    span.start >= replyTo.start &&
    span.end <= replyTo.end
  ) {
    return "reply_to";
  }

  const returnPath = email.returnPath;
  if (
    returnPath !== null &&
    span.start >= returnPath.start &&
    span.end <= returnPath.end
  ) {
    return "return_path";
  }

  return null;
}

/**
 * Map a text match to the safest evidence shape. Header spans are labelled and
 * control-sanitized without moving offsets; plain text spans keep the exact
 * original substring so `text.slice(start, end) === quote` always holds.
 */
export function buildEvidence(
  context: DetectionContext,
  span: TextSpan,
): Evidence | null {
  const field = headerFieldForSpan(context, span);
  if (field !== null) {
    const quote = sanitizeEvidenceQuote(span.quote);
    if (quote.length === 0) {
      return null;
    }
    return {
      kind: "email_header",
      field,
      start: span.start,
      end: span.end,
      quote,
    };
  }

  if (CONTROL_CHARACTER_PATTERN.test(span.quote)) {
    return null;
  }

  return {
    kind: "text_span",
    source: context.source,
    start: span.start,
    end: span.end,
    quote: span.quote,
  };
}

function boundedUrlEnd(
  text: string,
  start: number,
  end: number,
): number {
  let safeEnd = Math.min(end, text.length);
  if (safeEnd - start > MAX_URL_EVIDENCE_VALUE) {
    safeEnd = start + MAX_URL_EVIDENCE_VALUE;
    if (
      safeEnd < text.length &&
      isHighSurrogate(text.charCodeAt(safeEnd - 1)) &&
      isLowSurrogate(text.charCodeAt(safeEnd))
    ) {
      safeEnd -= 1;
    }
  }
  return safeEnd;
}

/**
 * URL evidence always points into the original input. `full` values are
 * capped at the contract's 300-character evidence bound; host and scheme
 * fields point at the exact substring when the raw input allows it.
 */
export function buildUrlPartEvidence(
  context: DetectionContext,
  url: ExtractedUrl,
  field: UrlPartField,
): Evidence | null {
  const text = context.text;
  let start = url.start;
  let end = url.end;

  if (field === "scheme") {
    const colonIndex = text.indexOf(":", url.start);
    if (colonIndex !== -1 && colonIndex < url.end) {
      end = colonIndex + 1;
    }
  } else if (field === "host") {
    const hostname = url.parsed.hostname.toLowerCase();
    const raw = text.slice(url.start, url.end).toLowerCase();
    const hostIndex = raw.indexOf(hostname);
    if (hostIndex !== -1) {
      start = url.start + hostIndex;
      end = start + hostname.length;
    }
  }

  end = boundedUrlEnd(text, start, end);
  if (start >= end) {
    return null;
  }

  const value = sanitizeEvidenceQuote(text.slice(start, end)).slice(
    0,
    MAX_URL_EVIDENCE_VALUE,
  );
  if (value.length === 0) {
    return null;
  }

  return {
    kind: "url_part",
    field,
    start,
    end,
    value,
  };
}

function isNegated(text: string, start: number): boolean {
  const prefix = text
    .slice(Math.max(0, start - 32), start)
    .toLowerCase();
  return NEGATION_PREFIX_PATTERN.test(prefix);
}

/**
 * Emit one raw candidate per reviewed phrase occurrence. There is no family
 * cap or merge here: Task 5 owns deduplication and caps.
 */
export function detectPhraseSignals(
  context: DetectionContext,
  definition: SignalDefinition,
  phrases: readonly string[],
): Signal[] {
  if (phrases.length === 0) {
    return [];
  }

  const spans = mergeSpans([
    findBoundedTextSpans(context.text, phrases),
    findSubjectPhraseSpans(context, phrases),
  ]);
  const signals: Signal[] = [];

  for (const span of spans) {
    if (isNegated(context.text, span.start)) {
      continue;
    }

    const evidence = buildEvidence(context, span);
    if (evidence === null) {
      continue;
    }

    signals.push({
      id: definition.id,
      family: definition.family,
      severity: definition.severity,
      title: definition.title,
      explanation: definition.explanation,
      evidence: [evidence],
      tacticIds: [...definition.tacticIds],
    });
  }

  return signals;
}

/** Run every reviewed phrase group for one family. */
export function detectPhraseFamily(
  context: DetectionContext,
  family: SignalFamily,
  include?: (definition: SignalDefinition) => boolean,
): Signal[] {
  const signals: Signal[] = [];

  for (const definition of SIGNAL_DEFINITIONS) {
    if (definition.family !== family) {
      continue;
    }
    if (include !== undefined && !include(definition)) {
      continue;
    }
    signals.push(
      ...detectPhraseSignals(
        context,
        definition,
        phrasesForSignal(definition.id),
      ),
    );
  }

  return signals;
}

export function buildSignal(
  definition: SignalDefinition,
  evidence: readonly Evidence[],
): Signal {
  return {
    id: definition.id,
    family: definition.family,
    severity: definition.severity,
    title: definition.title,
    explanation: definition.explanation,
    evidence: [...evidence],
    tacticIds: [...definition.tacticIds],
  };
}

export function pushSignal(
  signals: Signal[],
  definition: SignalDefinition,
  evidence: Evidence | null,
): void {
  if (evidence === null) {
    return;
  }

  signals.push(buildSignal(definition, [evidence]));
}
