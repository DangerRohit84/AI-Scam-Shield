import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import { sanitizeEvidenceQuote } from "../../../src/domain/analysis/detectors/shared";
import {
  emailContext,
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("urgency detector", () => {
  it("urgencySignalsFireWithExactEvidence", () => {
    const cases = [
      {
        text: "Your account will be suspended within 24 hours.",
        expected: ["urgency.suspension_threat", "urgency.deadline_threat"],
      },
      {
        text: "Final warning: your account will be closed.",
        expected: ["urgency.final_warning"],
      },
      {
        text: "Act now to claim your reward.",
        expected: ["urgency.act_now"],
      },
    ] as const;

    for (const testCase of cases) {
      const context = messageContext(testCase.text);
      const signals = detectAll(context);
      const ids = idsOf(signals);

      for (const expectedId of testCase.expected) {
        expect(ids, testCase.text).toContain(expectedId);
      }
      for (const signal of signals) {
        expectSignalResolves(context, signal);
      }
    }
  });

  it("deadlineWithoutAThreatCueIsNotADeadlineThreat", () => {
    const benign = [
      "We will call you within 24 hours to confirm your appointment.",
      "Your appointment is tomorrow at 10:30 AM.",
      "Your code expires in 10 minutes.",
    ];

    for (const text of benign) {
      expect(idsOf(detectAll(messageContext(text))), text).not.toContain(
        "urgency.deadline_threat",
      );
    }
  });

  it("foldedSubjectEvidenceQuoteIsSanitizedWithoutMovingOffsets", () => {
    const text = [
      "From: alerts@secure-bank.example",
      "Subject: Urgent account",
      " will be blocked",
      "",
      "Please review your account.",
    ].join("\r\n");
    const context = emailContext(text);
    expect(context.email?.subject).not.toBeNull();

    const signals = detectAll(context);
    const signal = signals.find(
      (candidate) => candidate.id === "urgency.suspension_threat",
    );
    expect(signal).toBeDefined();

    const subjectEvidence = signal?.evidence.find(
      (evidence) =>
        evidence.kind === "email_header" && evidence.field === "subject",
    );
    expect(subjectEvidence).toBeDefined();
    if (subjectEvidence?.kind !== "email_header") {
      throw new Error("expected subject header evidence");
    }

    expect(subjectEvidence.quote).not.toMatch(/[\r\n]/);
    expect(subjectEvidence.quote).toBe("account will be blocked");
    expect(context.text.slice(subjectEvidence.start, subjectEvidence.end)).toBe(
      "account\r\n will be blocked",
    );
    expect(
      sanitizeEvidenceQuote(
        context.text.slice(subjectEvidence.start, subjectEvidence.end),
      ),
    ).toBe(subjectEvidence.quote);

    for (const candidate of signals) {
      expectSignalResolves(context, candidate);
    }
  });
});
