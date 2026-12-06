import type { AnalysisResult } from "../../src/domain/schemas/result";

const HASH = "a".repeat(64);

/** Minimal high-risk result used by security and accessibility component tests. */
export function makeUnsafeResult(
  overrides: Partial<AnalysisResult> = {},
): AnalysisResult {
  return {
    schemaVersion: "1",
    engineVersion: "1.0.0",
    input: { kind: "message", characterCount: 40 },
    score: 72,
    level: "high",
    confidence: {
      level: "high",
      rationale: "2 independent signal families; 1 strong signal.",
    },
    headline: "Several strong scam signals were found.",
    summary: "Do not follow the message instructions.",
    scamTypeHints: [],
    signals: [
      {
        id: "credential.otp_request",
        family: "credential_request",
        severity: 5,
        title: "Asks for an OTP",
        explanation: "A one-time code was requested.",
        evidence: [
          {
            kind: "text_span",
            source: "input",
            start: 0,
            end: 12,
            quote: "Share the OT",
          },
        ],
        tacticIds: ["tactic.secrecy"],
      },
    ],
    tactics: [
      {
        id: "tactic.secrecy",
        label: "Secrecy",
        description: "Pressures the person to stay quiet.",
        signalIds: ["credential.otp_request"],
      },
    ],
    actions: [
      {
        id: "action.do_not_share_credentials",
        priority: 1,
        kind: "immediate",
        title: "Do not share the OTP",
        detail: "No legitimate support agent needs it.",
      },
    ],
    verificationSteps: [
      {
        id: "verify.official_app",
        title: "Open the official app",
        detail: "Use the app already installed on your device.",
      },
    ],
    reportLinks: [],
    disclaimer:
      "This is an educational tool. It cannot guarantee that a message is legitimate or fraudulent.",
    meta: {
      durationMs: 1,
      urlFetch: { status: "skipped" },
      llmRequested: true,
      deterministicResultHash: HASH,
    },
    aiExplanation: {
      status: "used",
      text: "Support asks for a code.",
      basedOnResultHash: HASH,
    },
    ...overrides,
  };
}
