import { describe, expect, it } from "vitest";

import { parseAnalyzeRequest } from "../../src/domain/schemas/request";
import {
  libraryEntriesSchema,
  libraryEntrySchema,
  quizQuestionSchema,
  quizQuestionsSchema,
} from "../../src/domain/schemas/content";
import { apiErrorSchema } from "../../src/domain/schemas/error";
import {
  analysisResultSchema,
  parseAnalysisResult,
} from "../../src/domain/schemas/result";

const HASH = "0123456789abcdef".repeat(4);
const LONG_KEY = "x".repeat(300);

const META = {
  durationMs: 0,
  urlFetch: { status: "skipped", reason: "not_url_input" },
  llmRequested: false,
  deterministicResultHash: HASH,
} as const;

function textSpanEvidence(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    kind: "text_span",
    source: "input",
    start: 0,
    end: 5,
    quote: "hello",
    ...overrides,
  };
}

function urlPartEvidence(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    kind: "url_part",
    field: "host",
    start: 8,
    end: 20,
    value: "bank.example",
    ...overrides,
  };
}

function makeSignal(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    id: "credential.otp_request",
    family: "credential_request",
    severity: 5,
    title: "Asks for an OTP",
    explanation: "The message asks for a one-time password.",
    evidence: [textSpanEvidence()],
    tacticIds: [],
    ...overrides,
  };
}

function makeResult(
  overrides: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    schemaVersion: "1",
    engineVersion: "1.0.0",
    input: { kind: "message", characterCount: 5 },
    score: 88,
    level: "critical",
    confidence: {
      level: "high",
      rationale: "Several independent signals agree.",
    },
    headline: "This looks like a phishing attempt.",
    summary: "The message asks for an OTP and pressures you to act.",
    scamTypeHints: [
      {
        type: "phishing_message",
        rationaleSignalIds: ["credential.otp_request"],
      },
    ],
    signals: [makeSignal()],
    tactics: [],
    actions: [
      {
        id: "action.do_not_share_otp",
        priority: 1,
        kind: "immediate",
        title: "Do not share the OTP",
        detail: "A real bank never asks you to share an OTP.",
      },
    ],
    verificationSteps: [
      {
        id: "verify.official_app",
        title: "Check the official app",
        detail: "Open your bank's app yourself instead of using the link.",
      },
    ],
    reportLinks: [
      {
        key: "in_cybercrime",
        label: "Report to India's cybercrime portal",
        url: "https://cybercrime.gov.in/",
        jurisdiction: "IN",
        description: "Official reporting channel.",
      },
    ],
    disclaimer: "This is a risk estimate, not a guarantee of safety.",
    meta: META,
    ...overrides,
  };
}

const validLibraryEntry = {
  slug: "otp-request-message",
  title: "Fake OTP request",
  category: "phishing_message",
  summary: "A message asks for an OTP to keep your account active.",
  redFlags: [
    "Asks you to share an OTP",
    "Says the account will be blocked",
    "Pushes you to act immediately",
  ],
  example: {
    text: "Your account will be blocked. Share the OTP sent to your phone.",
    url: "https://secure-bank.example/verify",
  },
  whyItWorks: "It borrows a familiar bank warning and adds time pressure.",
  actions: [
    "Do not share the OTP",
    "Open the bank's official app to check your account",
  ],
  verificationSteps: [
    "Call the number printed on your bank card",
    "Open the official app without using the link",
  ],
  reportKeys: ["in_cybercrime", "in_sancharsaathi"],
  relatedQuizIds: ["otp-request"],
} as const;

const validQuizQuestion = {
  id: "otp-request",
  category: "phishing_message",
  scenario:
    "A text says your account will be blocked unless you share the OTP you just received.",
  options: [
    { id: "a", label: "Share the OTP with the sender" },
    { id: "b", label: "Ignore it and open the official bank app" },
    { id: "c", label: "Forward the OTP to a friend" },
  ],
  correctOptionId: "b",
  explanation:
    "Banks do not ask for OTPs in messages. Open the official app yourself.",
  signalIds: ["credential.otp_request"],
} as const;

describe("contracts", () => {
  it("acceptsValidTextRequestAndRejectsUnknownKeys", () => {
    const valid = {
      kind: "text",
      channel: "message",
      text: "hello",
      aiExplanation: false,
    };

    const parsed = parseAnalyzeRequest(valid);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.aiExplanation).toBe(false);
    }

    const withResult = parseAnalyzeRequest({ ...valid, result: "safe" });
    expect(withResult.ok).toBe(false);
    if (!withResult.ok) {
      expect(withResult.error.request).toBeDefined();
    }

    const withLongKey = parseAnalyzeRequest({ ...valid, [LONG_KEY]: true });
    expect(withLongKey.ok).toBe(false);
    if (!withLongKey.ok) {
      const messages = Object.values(withLongKey.error).flat();
      expect(messages.length).toBeGreaterThan(0);
      for (const message of messages) {
        expect(message.length).toBeLessThanOrEqual(200);
      }
    }

    const badKind = parseAnalyzeRequest({ kind: "audio", text: "hello" });
    expect(badKind.ok).toBe(false);
  });

  it("rejectsOutOfRangeTextAndUrlLengths", () => {
    expect(
      parseAnalyzeRequest({
        kind: "text",
        channel: "message",
        text: "",
        aiExplanation: false,
      }).ok,
    ).toBe(false);
    expect(
      parseAnalyzeRequest({
        kind: "text",
        channel: "message",
        text: "a".repeat(20_001),
        aiExplanation: false,
      }).ok,
    ).toBe(false);
    expect(
      parseAnalyzeRequest({
        kind: "text",
        channel: "message",
        text: "a".repeat(20_000),
        aiExplanation: false,
      }).ok,
    ).toBe(true);

    expect(
      parseAnalyzeRequest({
        kind: "url",
        url: "",
        aiExplanation: false,
      }).ok,
    ).toBe(false);
    expect(
      parseAnalyzeRequest({
        kind: "url",
        url: "a".repeat(2_049),
        aiExplanation: false,
      }).ok,
    ).toBe(false);
    expect(
      parseAnalyzeRequest({
        kind: "url",
        url: "a".repeat(2_048),
        aiExplanation: false,
      }).ok,
    ).toBe(true);
  });

  it("honoursRuntimeLimitsBelowAbsoluteCaps", () => {
    const textRequest = (length: number) => ({
      kind: "text",
      channel: "message",
      text: "a".repeat(length),
      aiExplanation: false,
    });
    const urlRequest = (length: number) => ({
      kind: "url",
      url: "a".repeat(length),
      aiExplanation: false,
    });
    const limits = { maxTextChars: 100, maxUrlChars: 64 };

    expect(parseAnalyzeRequest(textRequest(101), limits).ok).toBe(false);
    expect(parseAnalyzeRequest(textRequest(100), limits).ok).toBe(true);
    expect(parseAnalyzeRequest(urlRequest(65), limits).ok).toBe(false);
    expect(parseAnalyzeRequest(urlRequest(64), limits).ok).toBe(true);

    const raised = { maxTextChars: 50_000, maxUrlChars: 50_000 };
    expect(parseAnalyzeRequest(textRequest(20_001), raised).ok).toBe(false);
    expect(parseAnalyzeRequest(urlRequest(2_049), raised).ok).toBe(false);
  });

  it("validatesEvidenceUnionAndResultBounds", () => {
    const valid = makeResult({
      signals: [
        makeSignal(),
        makeSignal({
          id: "url.lookalike_domain",
          family: "url_domain",
          evidence: [urlPartEvidence()],
        }),
      ],
    });
    expect(analysisResultSchema.safeParse(valid).success).toBe(true);
    expect(parseAnalysisResult(valid).ok).toBe(true);

    expect(
      analysisResultSchema.safeParse(
        makeResult({
          signals: [
            makeSignal({
              evidence: [textSpanEvidence({ start: 5, end: 5 })],
            }),
          ],
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          signals: [
            makeSignal({
              evidence: [
                textSpanEvidence({
                  start: 0,
                  end: 161,
                  quote: "a".repeat(161),
                }),
              ],
            }),
          ],
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          signals: Array.from({ length: 13 }, (_, index) =>
            makeSignal({ id: `signal.${index}` }),
          ),
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({ signals: [makeSignal({ evidence: [] })] }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          tactics: [
            {
              id: "tactic.secrecy",
              label: "Secrecy",
              description: "Asks you to keep the request secret.",
              signalIds: [],
            },
          ],
        }),
      ).success,
    ).toBe(false);

    const invalid = parseAnalysisResult(makeResult({ score: 101 }));
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.some((message) => message.includes("score"))).toBe(
        true,
      );
    }

    const notAnObject = parseAnalysisResult(null);
    expect(notAnObject.ok).toBe(false);
    if (!notAnObject.ok) {
      expect(notAnObject.error.length).toBeGreaterThan(0);
    }
  });

  it("validatesAiExplanationHashAndFallbackShape", () => {
    const used = makeResult({
      aiExplanation: {
        status: "used",
        text: "This message pressures you to share a one-time password.",
        basedOnResultHash: HASH,
      },
      meta: { ...META, llmRequested: true },
    });
    expect(analysisResultSchema.safeParse(used).success).toBe(true);

    const fallback = makeResult({
      aiExplanation: {
        status: "fallback",
        note: "AI wording was unavailable, so the verified summary is shown.",
        basedOnResultHash: HASH,
      },
      meta: { ...META, llmRequested: true },
    });
    expect(analysisResultSchema.safeParse(fallback).success).toBe(true);

    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: {
            status: "used",
            text: "Wording.",
            basedOnResultHash: "a".repeat(63),
          },
          meta: { ...META, llmRequested: true },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: {
            status: "used",
            text: "Wording.",
            basedOnResultHash: "z".repeat(64),
          },
          meta: { ...META, llmRequested: true },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: { status: "used", basedOnResultHash: HASH },
          meta: { ...META, llmRequested: true },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: { status: "fallback", basedOnResultHash: HASH },
          meta: { ...META, llmRequested: true },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: {
            status: "used",
            text: "Wording.",
            basedOnResultHash: "b".repeat(64),
          },
          meta: { ...META, llmRequested: true },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({
          aiExplanation: {
            status: "used",
            text: "Wording.",
            basedOnResultHash: HASH,
          },
        }),
      ).success,
    ).toBe(false);
    expect(
      analysisResultSchema.safeParse(
        makeResult({ meta: { ...META, llmRequested: true } }),
      ).success,
    ).toBe(false);
  });

  it("rejectsUnsafeErrorDetails", () => {
    const valid = {
      error: {
        code: "invalid_input",
        message: "The request could not be processed.",
        fieldErrors: { text: ["Enter a message."] },
      },
      requestId: "req-12345678",
    };
    expect(apiErrorSchema.safeParse(valid).success).toBe(true);

    expect(
      apiErrorSchema.safeParse({
        ...valid,
        error: { ...valid.error, stack: "Error: boom\n    at handler" },
      }).success,
    ).toBe(false);
    expect(
      apiErrorSchema.safeParse({
        ...valid,
        error: {
          ...valid.error,
          upstream: { status: 500, body: "<html>provider error</html>" },
        },
      }).success,
    ).toBe(false);
    expect(
      apiErrorSchema.safeParse({ ...valid, requestId: "short" }).success,
    ).toBe(false);
  });

  it("contentSchemasRejectHtmlAndLiveExampleUrls", () => {
    expect(libraryEntrySchema.safeParse(validLibraryEntry).success).toBe(true);

    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        title: "<b>Fake OTP request</b>",
      }).success,
    ).toBe(false);
    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        summary: "<script>alert(1)</script>",
      }).success,
    ).toBe(false);
    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        example: {
          ...validLibraryEntry.example,
          url: "https://secure-bank-login.com/verify",
        },
      }).success,
    ).toBe(false);
    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        example: {
          text: "Open https://secure-bank-login.com/verify now.",
          url: "https://secure-bank.example/verify",
        },
      }).success,
    ).toBe(false);
    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        example: { text: "Open https://%%% now." },
      }).success,
    ).toBe(false);
    expect(
      libraryEntrySchema.safeParse({
        ...validLibraryEntry,
        example: {
          text: "Use the reserved example link.",
          url: "https://example/verify",
        },
      }).success,
    ).toBe(true);

    expect(libraryEntriesSchema.safeParse([validLibraryEntry]).success).toBe(
      true,
    );
    expect(
      libraryEntriesSchema.safeParse([
        validLibraryEntry,
        { ...validLibraryEntry, title: "Another title" },
      ]).success,
    ).toBe(false);

    expect(quizQuestionSchema.safeParse(validQuizQuestion).success).toBe(true);
    expect(quizQuestionsSchema.safeParse([validQuizQuestion]).success).toBe(
      true,
    );
    expect(
      quizQuestionsSchema.safeParse([validQuizQuestion, { ...validQuizQuestion }])
        .success,
    ).toBe(false);
    expect(
      quizQuestionSchema.safeParse({
        ...validQuizQuestion,
        correctOptionId: "z",
      }).success,
    ).toBe(false);
    expect(
      quizQuestionSchema.safeParse({
        ...validQuizQuestion,
        options: [
          { id: "a", label: "One" },
          { id: "a", label: "Two" },
          { id: "b", label: "Three" },
        ],
      }).success,
    ).toBe(false);
    expect(
      quizQuestionSchema.safeParse({
        ...validQuizQuestion,
        scenario: "<img src=x onerror=alert(1)>",
      }).success,
    ).toBe(false);
  });
});
