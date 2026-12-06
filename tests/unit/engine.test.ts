import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  analyzeText,
  analyzeUrlString,
} from "../../src/domain/analysis/engine";
import {
  canonicalJson,
  canonicalizeAssessment,
  computeDeterministicResultHash,
} from "../../src/domain/analysis/canonical";
import { deriveLevel } from "../../src/domain/analysis/scoring";
import { parseAnalysisResult } from "../../src/domain/schemas/result";
import type {
  AnalysisResult,
  Evidence,
  Signal,
} from "../../src/domain/schemas/result";
import { sha256Hex } from "../../src/domain/hash";

const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/;
const CONTROL_GLOBAL = /[\u0000-\u001f\u007f-\u009f]/g;
const HEX_64 = /^[0-9a-f]{64}$/;

const PHISHING_MESSAGE =
  "Your HDFC Bank account will be suspended within 24 hours. Share your OTP and pay the processing fee at http://hdfc-verify.example.com/login. Keep this confidential.";

const FOLDED_EMAIL = [
  'From: "HDFC Bank Support" <alerts@hdfc-secure.example.com>',
  "Reply-To: help@secure-mail.example.net",
  "Subject: account will be",
  " suspended within 24 hours",
  "",
  "Share your OTP and reactivate your account.",
  "http://hdfcbank-login.example.com/verify",
].join("\r\n");

const OFFER_TEXT =
  "Congratulations! You have won a free iPhone and 1 crore prize. Pay the processing fee to claim your prize. Guaranteed job with high salary guaranteed. Join our trading group. Only today! http://paytm-offer.example.com/claim";

const PAGE_URL = "http://paypa1-secure.example.com/login";

const PAGE_SIGNAL: Signal = {
  id: "credential.otp_request",
  family: "credential_request",
  severity: 5,
  title: "Page asks for a one-time code",
  explanation:
    "The page asks for a one-time code. Check the page through the official app instead.",
  evidence: [
    {
      kind: "page_excerpt",
      field: "body",
      quote: "Enter the one-time code sent to your phone",
    },
  ],
  tacticIds: [],
};

function sanitize(value: string): string {
  return value
    .replace(CONTROL_GLOBAL, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function assertEvidenceBounds(
  result: AnalysisResult,
  inputText: string,
): void {
  expect(result.signals.length).toBeLessThanOrEqual(12);

  for (const signal of result.signals) {
    expect(signal.evidence.length).toBeGreaterThanOrEqual(1);
    expect(signal.evidence.length).toBeLessThanOrEqual(3);

    for (const evidence of signal.evidence) {
      assertNoControl(evidence, signal.id);

      if (evidence.kind === "text_span") {
        expect(evidence.quote.length).toBeLessThanOrEqual(160);
        if (evidence.source === "input") {
          expect(inputText.slice(evidence.start, evidence.end)).toBe(
            evidence.quote,
          );
        }
      } else if (evidence.kind === "email_header") {
        expect(evidence.quote.length).toBeLessThanOrEqual(160);
        expect(sanitize(inputText.slice(evidence.start, evidence.end))).toBe(
          evidence.quote,
        );
      } else if (evidence.kind === "url_part") {
        expect(evidence.value.length).toBeLessThanOrEqual(300);
        const raw = sanitize(inputText.slice(evidence.start, evidence.end));
        expect(raw.startsWith(evidence.value)).toBe(true);
      } else {
        expect(evidence.quote.length).toBeLessThanOrEqual(160);
      }
    }
  }
}

function assertNoControl(evidence: Evidence, signalId: string): void {
  const text =
    "quote" in evidence
      ? evidence.quote
      : evidence.kind === "url_part"
        ? evidence.value
        : "";
  expect(text, signalId).not.toMatch(CONTROL_PATTERN);
}

function assertResultInvariants(
  result: AnalysisResult,
  inputText: string,
): void {
  const parsed = parseAnalysisResult(result);
  expect(parsed.ok, parsed.ok ? "" : parsed.error.join("; ")).toBe(true);
  expect(Number.isInteger(result.score)).toBe(true);
  expect(result.score).toBeGreaterThanOrEqual(0);
  expect(result.score).toBeLessThanOrEqual(100);
  expect(result.level).toBe(deriveLevel(result.score));
  expect(result.meta.deterministicResultHash).toMatch(HEX_64);
  expect(result.meta.durationMs).toBe(0);
  expect(result.meta.llmRequested).toBe(false);
  expect(result.aiExplanation).toBeUndefined();
  expect(result.actions.length).toBeGreaterThanOrEqual(1);
  expect(result.actions.length).toBeLessThanOrEqual(6);
  expect(result.verificationSteps.length).toBeGreaterThanOrEqual(1);
  expect(result.verificationSteps.length).toBeLessThanOrEqual(5);

  assertEvidenceBounds(result, inputText);

  const signalIds = new Set(result.signals.map((signal) => signal.id));
  for (const tactic of result.tactics) {
    expect(tactic.signalIds.length).toBeGreaterThanOrEqual(1);
    for (const signalId of tactic.signalIds) {
      expect(signalIds.has(signalId)).toBe(true);
    }
  }
  for (const hint of result.scamTypeHints) {
    expect(hint.rationaleSignalIds.length).toBeGreaterThanOrEqual(1);
    for (const signalId of hint.rationaleSignalIds) {
      expect(signalIds.has(signalId)).toBe(true);
    }
  }

  const actionIds = result.actions.map((action) => action.id);
  if (result.level === "high" || result.level === "critical") {
    expect(actionIds).toContain("action.second_channel");
    expect(actionIds).toContain("action.report_and_protect");
  }
  if (result.level === "low") {
    expect(actionIds).not.toContain("action.report_and_protect");
    expect(actionIds).toContain("action.low_caution");
  }
  if (result.level === "caution") {
    expect(actionIds).not.toContain("action.report_and_protect");
  }

  const allowedLinks = new Set([
    "in_cybercrime",
    "in_sancharsaathi",
    "global_safebrowsing",
  ]);
  for (const link of result.reportLinks) {
    expect(allowedLinks.has(link.key)).toBe(true);
    expect(link.url).toMatch(/^https:\/\//);
  }
  if (result.level === "low") {
    expect(result.reportLinks).toEqual([]);
  }

  for (let index = 1; index < result.signals.length; index += 1) {
    const previous = result.signals[index - 1];
    const current = result.signals[index];
    if (previous === undefined || current === undefined) {
      continue;
    }
    expect(previous.severity).toBeGreaterThanOrEqual(current.severity);
    if (previous.severity === current.severity) {
      expect(previous.id <= current.id).toBe(true);
    }
  }
}

describe("deterministic analysis engine", () => {
  it("invariantsHoldForEveryResult", () => {
    const cases: readonly {
      result: AnalysisResult;
      inputText: string;
    }[] = [
      {
        result: analyzeText({ kind: "message", text: PHISHING_MESSAGE }),
        inputText: PHISHING_MESSAGE,
      },
      {
        result: analyzeText({ kind: "email", text: FOLDED_EMAIL }),
        inputText: FOLDED_EMAIL,
      },
      {
        result: analyzeText({ kind: "offer", text: OFFER_TEXT }),
        inputText: OFFER_TEXT,
      },
      {
        result: analyzeUrlString({ url: PAGE_URL }),
        inputText: PAGE_URL,
      },
      {
        result: analyzeUrlString({
          url: PAGE_URL,
          fetchMeta: { status: "success", httpStatus: 200, bytesRead: 42 },
          pageSignals: [PAGE_SIGNAL],
        }),
        inputText: PAGE_URL,
      },
      {
        result: analyzeText({ kind: "message", text: "Hello" }),
        inputText: "Hello",
      },
    ];

    for (const item of cases) {
      assertResultInvariants(item.result, item.inputText);
    }
  });

  it("goldenHashesAndCanonicalSerializerAreStable", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );

    expect(
      canonicalJson({ b: 1, a: { d: 2, c: [3, { z: null }] } }),
    ).toBe('{"a":{"c":[3,{"z":null}],"d":2},"b":1}');

    const representative = [
      "",
      "abc",
      "The quick brown fox jumps over the lazy dog",
      "a".repeat(1_000),
      "Payment failed: ₹499 — नमस्ते 🚀",
    ];
    for (const value of representative) {
      const expected = createHash("sha256").update(value, "utf8").digest("hex");
      expect(sha256Hex(value), value.slice(0, 24)).toBe(expected);
    }
  });

  it("sanitizesFoldedEmailEvidenceWithoutMovingOffsets", () => {
    const result = analyzeText({ kind: "email", text: FOLDED_EMAIL });
    const headerEvidence = result.signals
      .flatMap((signal) => signal.evidence)
      .find(
        (evidence) =>
          evidence.kind === "email_header" && evidence.field === "subject",
      );

    expect(headerEvidence).toBeDefined();
    if (headerEvidence === undefined || headerEvidence.kind !== "email_header") {
      throw new Error("missing subject evidence");
    }
    expect(headerEvidence.quote).not.toMatch(CONTROL_PATTERN);
    expect(
      sanitize(
        FOLDED_EMAIL.slice(headerEvidence.start, headerEvidence.end),
      ),
    ).toBe(headerEvidence.quote);
  });

  it("resultIsDeterministicAndOrderIsStable", () => {
    const first = analyzeText({ kind: "message", text: PHISHING_MESSAGE });
    const second = analyzeText({ kind: "message", text: PHISHING_MESSAGE });
    expect(second).toEqual(first);
    expect(second.meta.deterministicResultHash).toBe(
      first.meta.deterministicResultHash,
    );
    expect(second.signals.map((signal) => signal.id)).toEqual(
      first.signals.map((signal) => signal.id),
    );

    const urlFirst = analyzeUrlString({
      url: PAGE_URL,
      fetchMeta: { status: "success", httpStatus: 200, bytesRead: 7 },
      pageSignals: [PAGE_SIGNAL],
    });
    const urlSecond = analyzeUrlString({
      url: PAGE_URL,
      fetchMeta: { status: "success", httpStatus: 200, bytesRead: 7 },
      pageSignals: [PAGE_SIGNAL],
    });
    expect(urlSecond).toEqual(urlFirst);
  });

  it("urlAnalysisMergesPageSignalsInOnePass", () => {
    const withoutPage = analyzeUrlString({ url: PAGE_URL });
    expect(withoutPage.meta.urlFetch).toEqual({ status: "skipped" });

    const fetchMeta = {
      status: "success" as const,
      httpStatus: 200,
      bytesRead: 512,
    };
    const withPage = analyzeUrlString({
      url: PAGE_URL,
      fetchMeta,
      pageSignals: [PAGE_SIGNAL],
    });

    expect(withPage.input.kind).toBe("url");
    expect(withPage.meta.urlFetch).toEqual(fetchMeta);
    expect(withPage.signals.map((signal) => signal.id)).toContain(
      PAGE_SIGNAL.id,
    );
    expect(withPage.score).toBeGreaterThan(withoutPage.score);
    expect(withPage.meta.deterministicResultHash).not.toBe(
      withoutPage.meta.deterministicResultHash,
    );

    // Non-authoritative fetch metadata is excluded from the hash, while merged
    // page signals are authoritative and therefore change it. Fetch status is
    // not tested here because it feeds the authoritative confidence rationale.
    const sameSignalsDifferentFetch = analyzeUrlString({
      url: PAGE_URL,
      fetchMeta: { status: "success", httpStatus: 201, bytesRead: 9 },
      pageSignals: [PAGE_SIGNAL],
    });
    expect(sameSignalsDifferentFetch.meta.deterministicResultHash).toBe(
      withPage.meta.deterministicResultHash,
    );
  });

  it("hashExcludesInputMetaAndAiExplanation", () => {
    const result = analyzeText({ kind: "message", text: PHISHING_MESSAGE });
    expect(result.signals.length).toBeGreaterThan(0);
    const baseHash = computeDeterministicResultHash(result);
    expect(baseHash).toMatch(HEX_64);

    const canonical = canonicalizeAssessment(result);
    expect("input" in canonical).toBe(false);
    expect("meta" in canonical).toBe(false);
    expect("aiExplanation" in canonical).toBe(false);

    const changedInput: AnalysisResult = {
      ...result,
      input: {
        ...result.input,
        characterCount: result.input.characterCount + 1,
      },
    };
    const changedMeta: AnalysisResult = {
      ...result,
      meta: { ...result.meta, durationMs: 999 },
    };
    const changedAi: AnalysisResult = {
      ...result,
      meta: { ...result.meta, llmRequested: true },
      aiExplanation: {
        status: "fallback",
        note: "Simplified wording was not available.",
        basedOnResultHash: result.meta.deterministicResultHash,
      },
    };

    expect(computeDeterministicResultHash(changedInput)).toBe(baseHash);
    expect(computeDeterministicResultHash(changedMeta)).toBe(baseHash);
    expect(computeDeterministicResultHash(changedAi)).toBe(baseHash);

    const changedScore: AnalysisResult = {
      ...result,
      score: result.score === 100 ? 99 : result.score + 1,
    };
    expect(computeDeterministicResultHash(changedScore)).not.toBe(baseHash);

    const firstSignal = result.signals[0];
    const firstAction = result.actions[0];
    if (firstSignal === undefined || firstAction === undefined) {
      throw new Error("expected at least one signal and action");
    }
    const changedSignal: AnalysisResult = {
      ...result,
      signals: [
        { ...firstSignal, title: "Changed signal title" },
        ...result.signals.slice(1),
      ],
    };
    const changedAction: AnalysisResult = {
      ...result,
      actions: [
        { ...firstAction, title: "Changed action title" },
        ...result.actions.slice(1),
      ],
    };
    expect(computeDeterministicResultHash(changedSignal)).not.toBe(baseHash);
    expect(computeDeterministicResultHash(changedAction)).not.toBe(baseHash);
  });

  it("handlesInvalidUrlStringsAsLexicalLowResults", () => {
    const result = analyzeUrlString({ url: "not a url" });
    expect(result.input.kind).toBe("url");
    expect(result.input.urlHost).toBeUndefined();
    expect(result.meta.urlFetch).toEqual({ status: "skipped" });
    expect(result.level).toBe("low");
    expect(parseAnalysisResult(result).ok).toBe(true);
  });
});
