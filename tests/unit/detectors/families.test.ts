import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import { detectPhraseSignals } from "../../../src/domain/analysis/detectors/shared";
import { getSignalDefinition } from "../../../src/domain/analysis/signal-defs";
import type { DetectionContext } from "../../../src/domain/analysis/types";
import type { SignalFamily } from "../../../src/domain/schemas/result";
import { EN_PHRASE_GROUPS } from "../../../src/content/lexicons/en";
import {
  emailContext,
  expectSignalResolves,
  idsOf,
  messageContext,
  urlContext,
} from "./test-context";

type FamilyCase = {
  family: SignalFamily;
  context: DetectionContext;
};

const FAMILY_CASES: readonly FamilyCase[] = [
  { family: "url_domain", context: urlContext("http://paytm-kyc.top/verify") },
  {
    family: "credential_request",
    context: messageContext("Please share your OTP with our support team."),
  },
  {
    family: "urgency_pressure",
    context: messageContext(
      "Your account will be suspended within 24 hours.",
    ),
  },
  {
    family: "financial_lure",
    context: messageContext(
      "You have won a prize. Pay the processing fee to claim it.",
    ),
  },
  {
    family: "impersonation",
    context: messageContext(
      "Official notice from the Income Tax Department.",
    ),
  },
  {
    family: "manipulation_tactic",
    context: messageContext(
      "Keep this confidential and do not tell anyone.",
    ),
  },
  {
    family: "language_obfuscation",
    context: messageContext("Please ver1fy your acc0unt."),
  },
  {
    family: "offer_anomaly",
    context: messageContext(
      "Guaranteed job with no interview required. Earn 50,000 per day.",
    ),
  },
];

describe("detector families", () => {
  it("eachFamilyFiresWithEvidenceAndStableId", () => {
    for (const testCase of FAMILY_CASES) {
      const signals = detectAll(testCase.context);
      expect(signals.length, testCase.family).toBeGreaterThan(0);

      const familySignals = signals.filter(
        (signal) => signal.family === testCase.family,
      );
      expect(familySignals.length, testCase.family).toBeGreaterThan(0);

      for (const signal of familySignals) {
        expectSignalResolves(testCase.context, signal);
      }

      // Identical context and detector order must produce identical output.
      expect(detectAll(testCase.context)).toEqual(signals);
    }
  });

  it("detectorWithoutEvidenceSuppressesSignal", () => {
    const definition = getSignalDefinition("credential.otp_request");
    const context = messageContext("Share your OTP now.");

    expect(detectPhraseSignals(context, definition, [])).toEqual([]);
    expect(detectAll(messageContext(""))).toEqual([]);

    // lang.grammar_cues intentionally ships no matcher in v1: grammar and
    // style are not fraud evidence, so the definition must never fabricate a
    // signal without evidence.
    const grammarGroup = EN_PHRASE_GROUPS.find(
      (group) => group.signalId === "lang.grammar_cues",
    );
    expect(grammarGroup?.phrases).toEqual([]);
    expect(
      idsOf(detectAll(messageContext("Kindly do the needful."))),
    ).not.toContain("lang.grammar_cues");
  });

  it("familyCapsAreNotAppliedInDetectors", () => {
    const repeated = Array.from(
      { length: 5 },
      () => "Share your OTP now.",
    ).join(" ");
    const context = messageContext(repeated);
    const otpSignals = detectAll(context).filter(
      (signal) => signal.id === "credential.otp_request",
    );

    expect(otpSignals).toHaveLength(5);
    const starts = otpSignals.map((signal) => {
      const [evidence] = signal.evidence;
      if (evidence?.kind !== "text_span") {
        throw new Error("expected a text span evidence item");
      }
      return evidence.start;
    });
    expect(new Set(starts).size).toBe(5);

    const repeatedUrls = Array.from(
      { length: 5 },
      () => "https://bit.ly/example",
    ).join(" ");
    const shortenerSignals = detectAll(
      messageContext(repeatedUrls),
    ).filter((signal) => signal.id === "url.shortener");
    expect(shortenerSignals).toHaveLength(5);
  });

  it("textSpanEvidenceUsesPageSource", () => {
    const context: DetectionContext = {
      inputKind: "url",
      source: "page",
      text: "Please share your OTP now.",
      urls: [],
      email: null,
      page: {
        finalUrl: "https://example.com/verify",
        title: "Verify",
        text: "Please share your OTP now.",
        formCounts: { password: 0, email: 1, hidden: 0 },
        warnings: [],
      },
    };
    const signals = detectAll(context);
    const credential = signals.find(
      (signal) => signal.id === "credential.otp_request",
    );
    expect(credential).toBeDefined();

    for (const evidence of credential?.evidence ?? []) {
      if (evidence.kind === "text_span") {
        expect(evidence.source).toBe("page");
      }
    }
  });

  it("emailInputStillUsesParsedHeadersForImpersonationEvidence", () => {
    const context = emailContext(
      [
        'From: "SBI Support" <sbi.help@gmail.com>',
        "Subject: KYC pending",
        "",
        "Update now.",
      ].join("\r\n"),
    );
    const signals = detectAll(context);
    expect(idsOf(signals)).toContain("impersonation.freemail_corporate_claim");
    for (const signal of signals) {
      expectSignalResolves(context, signal);
    }
  });
});
