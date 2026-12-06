import { expect } from "vitest";

import type {
  DetectionContext,
  PageContext,
} from "../../../src/domain/analysis/types";
import { sanitizeEvidenceQuote } from "../../../src/domain/analysis/detectors/shared";
import { getSignalDefinition } from "../../../src/domain/analysis/signal-defs";
import { parseEmailInput } from "../../../src/domain/parsing/email";
import { extractUrls, parseUrlInput } from "../../../src/domain/parsing/url";
import type { Evidence, Signal } from "../../../src/domain/schemas/result";

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f-\u009f]/;
const SIGNAL_ID_PATTERN = /^[a-z0-9]+(?:\.[a-z0-9_]+)+$/;

export function messageContext(
  text: string,
  inputKind: "message" | "offer" = "message",
): DetectionContext {
  return {
    inputKind,
    source: "input",
    text,
    urls: extractUrls(text),
    email: null,
    page: null,
  };
}

export function emailContext(text: string): DetectionContext {
  return {
    inputKind: "email",
    source: "input",
    text,
    urls: extractUrls(text),
    email: parseEmailInput(text),
    page: null,
  };
}

export function urlContext(raw: string): DetectionContext {
  const parsed = parseUrlInput(raw);
  if (!parsed.ok) {
    throw new Error(`test URL did not parse: ${parsed.error}`);
  }

  return {
    inputKind: "url",
    source: "input",
    text: raw,
    urls: [{ raw, start: 0, end: raw.length, parsed: parsed.value.parsed }],
    email: null,
    page: null,
  };
}

export function pageDetectionContext(page: PageContext): DetectionContext {
  return {
    inputKind: "url",
    source: "page",
    text: page.text,
    urls: extractUrls(page.text),
    email: null,
    page,
  };
}

function expectBoundedSpan(
  text: string,
  start: number,
  end: number,
  maxQuoteChars: number,
): string {
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  expect(end).toBeLessThanOrEqual(text.length);
  const quote = text.slice(start, end);
  expect(quote.length).toBeGreaterThan(0);
  expect(quote.length).toBeLessThanOrEqual(maxQuoteChars);
  return quote;
}

export function expectEvidenceResolves(
  context: DetectionContext,
  evidence: Evidence,
): void {
  if (evidence.kind === "text_span") {
    expect(evidence.source).toBe(context.source);
    const quote = expectBoundedSpan(
      context.text,
      evidence.start,
      evidence.end,
      160,
    );
    expect(quote).toBe(evidence.quote);
    expect(evidence.quote).not.toMatch(CONTROL_CHARACTER_PATTERN);
    return;
  }

  if (evidence.kind === "email_header") {
    const raw = expectBoundedSpan(
      context.text,
      evidence.start,
      evidence.end,
      160,
    );
    expect(sanitizeEvidenceQuote(raw)).toBe(evidence.quote);
    expect(evidence.quote).not.toMatch(CONTROL_CHARACTER_PATTERN);
    return;
  }

  if (evidence.kind === "url_part") {
    const raw = expectBoundedSpan(
      context.text,
      evidence.start,
      evidence.end,
      300,
    );
    expect(raw.length).toBeGreaterThan(0);
    expect(evidence.value).toBe(sanitizeEvidenceQuote(raw).slice(0, 300));
    expect(evidence.value).not.toMatch(CONTROL_CHARACTER_PATTERN);
    return;
  }

  expect(evidence.field).toMatch(/^(title|form|body)$/);
  expect(evidence.quote.length).toBeGreaterThan(0);
  expect(evidence.quote.length).toBeLessThanOrEqual(160);
  expect(evidence.quote).not.toMatch(CONTROL_CHARACTER_PATTERN);
}

export function expectSignalResolves(
  context: DetectionContext,
  signal: Signal,
): void {
  expect(signal.id).toMatch(SIGNAL_ID_PATTERN);
  const definition = getSignalDefinition(signal.id);
  expect(signal.family).toBe(definition.family);
  expect(signal.severity).toBe(definition.severity);
  expect(signal.severity).toBeGreaterThanOrEqual(1);
  expect(signal.severity).toBeLessThanOrEqual(5);
  expect(signal.title).toBe(definition.title);
  expect(signal.explanation).toBe(definition.explanation);
  expect(signal.explanation.length).toBeGreaterThan(0);
  expect(signal.explanation.length).toBeLessThanOrEqual(500);
  expect(signal.evidence.length).toBeGreaterThanOrEqual(1);
  expect(signal.evidence.length).toBeLessThanOrEqual(3);
  expect(signal.tacticIds.length).toBeLessThanOrEqual(4);

  for (const evidence of signal.evidence) {
    expectEvidenceResolves(context, evidence);
  }

  for (const tacticId of signal.tacticIds) {
    expect(() => getSignalDefinition(tacticId)).not.toThrow();
  }
}

export function idsOf(signals: readonly Signal[]): string[] {
  return signals.map((signal) => signal.id);
}
