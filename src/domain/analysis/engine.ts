import { detectAll } from "./detectors";
import { assembleResult } from "./assemble";
import {
  calibrateScore,
  deriveLevel,
  selectSignals,
  summarizeRawPoints,
} from "./scoring";
import { computeConfidence } from "./confidence";
import {
  selectActions,
  selectReportLinks,
  selectVerificationSteps,
} from "./actions";
import { buildTactics, deriveScamTypeHints } from "./explain";
import {
  renderDisclaimer,
  renderHeadline,
  renderSummary,
} from "./templates";
import type { DetectionContext } from "./types";
import { parseEmailInput } from "../parsing/email";
import type { EmailHeaders } from "../parsing/email";
import { extractUrls, parseUrlInput } from "../parsing/url";
import type { ExtractedUrl } from "../parsing/url";
import type {
  AnalysisResult,
  InputKind,
  Signal,
  UrlFetchMeta,
} from "../schemas/result";

export type AnalyzeTextInput = {
  readonly kind: "message" | "email" | "offer";
  readonly text: string;
};

export type AnalyzeUrlStringInput = {
  readonly url: string;
  readonly fetchMeta?: UrlFetchMeta;
  readonly pageSignals?: readonly Signal[];
};

function defaultUrlFetch(): UrlFetchMeta {
  return { status: "skipped" };
}

function hasParsedHeaders(email: EmailHeaders | null): boolean {
  return (
    email !== null &&
    (email.from !== null ||
      email.replyTo !== null ||
      email.returnPath !== null ||
      email.subject !== null)
  );
}

function buildInputMetadata(
  kind: InputKind,
  characterCount: number,
  urlHost?: string,
): AnalysisResult["input"] {
  return urlHost === undefined
    ? { kind, characterCount }
    : { kind, characterCount, urlHost };
}

function buildContext(
  kind: InputKind,
  text: string,
  urls: readonly ExtractedUrl[],
  email: EmailHeaders | null,
): DetectionContext {
  return {
    inputKind: kind,
    source: "input",
    text,
    urls,
    email,
    page: null,
  };
}

/**
 * Analyze pasted message, email, or offer text. Parsing, detection, scoring,
 * copy selection, and validation are one synchronous pass with no clock,
 * locale, randomness, environment, or network dependency.
 */
export function analyzeText(input: AnalyzeTextInput): AnalysisResult {
  const text = input.text;
  const email =
    input.kind === "email" ? parseEmailInput(text) : null;
  const urls = extractUrls(text);
  const context = buildContext(input.kind, text, urls, email);
  const detected = detectAll(context);
  const signals = selectSignals(detected);
  const score = calibrateScore(summarizeRawPoints(signals));
  const level = deriveLevel(score);
  const urlFetch = defaultUrlFetch();
  const confidence = computeConfidence({
    distinctFamilies: new Set(signals.map((signal) => signal.family)).size,
    strongSignals: signals.filter((signal) => signal.severity >= 4).length,
    inputLength: text.length,
    urlPresent: urls.length > 0,
    urlFetchStatus: urlFetch.status,
    emailHeadersParsed: hasParsedHeaders(email),
    // v1 has no reviewed deterministic rule for conflicting cues.
    conflictingCues: false,
  });

  return assembleResult({
    input: buildInputMetadata(input.kind, text.length),
    score,
    confidence,
    headline: renderHeadline(level, signals, input.kind),
    summary: renderSummary(level, score, signals, input.kind),
    scamTypeHints: deriveScamTypeHints(signals, input.kind),
    signals,
    tactics: buildTactics(signals),
    actions: selectActions(level, signals, input.kind),
    verificationSteps: selectVerificationSteps(level, signals, input.kind),
    reportLinks: selectReportLinks(level),
    disclaimer: renderDisclaimer(),
    urlFetch,
  });
}

/**
 * Analyze one URL-mode input using lexical checks plus any page facts the
 * caller already fetched. This function never fetches. Page signals are merged
 * into the same selection/scoring pass and the hash covers the merged result.
 */
export function analyzeUrlString(
  input: AnalyzeUrlStringInput,
): AnalysisResult {
  const text = input.url;
  const parsed = parseUrlInput(text);
  const urls: ExtractedUrl[] =
    parsed.ok
      ? [
          {
            raw: text,
            start: 0,
            end: text.length,
            parsed: parsed.value.parsed,
          },
        ]
      : [];
  const context = buildContext("url", text, urls, null);
  const detected = detectAll(context);
  const signals = selectSignals([
    ...detected,
    ...(input.pageSignals ?? []),
  ]);
  const score = calibrateScore(summarizeRawPoints(signals));
  const level = deriveLevel(score);
  const urlFetch: UrlFetchMeta =
    input.fetchMeta === undefined ? defaultUrlFetch() : { ...input.fetchMeta };
  const confidence = computeConfidence({
    distinctFamilies: new Set(signals.map((signal) => signal.family)).size,
    strongSignals: signals.filter((signal) => signal.severity >= 4).length,
    inputLength: text.length,
    urlPresent: urls.length > 0,
    urlFetchStatus: urlFetch.status,
    emailHeadersParsed: false,
    // v1 has no reviewed deterministic rule for conflicting cues.
    conflictingCues: false,
  });

  return assembleResult({
    input: buildInputMetadata(
      "url",
      text.length,
      parsed.ok ? parsed.value.hostname : undefined,
    ),
    score,
    confidence,
    headline: renderHeadline(level, signals, "url"),
    summary: renderSummary(level, score, signals, "url"),
    scamTypeHints: deriveScamTypeHints(signals, "url"),
    signals,
    tactics: buildTactics(signals),
    actions: selectActions(level, signals, "url"),
    verificationSteps: selectVerificationSteps(level, signals, "url"),
    reportLinks: selectReportLinks(level),
    disclaimer: renderDisclaimer(),
    urlFetch,
  });
}
