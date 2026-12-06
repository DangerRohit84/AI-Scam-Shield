import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  emailContext,
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("impersonation detector", () => {
  it("brandLinkMismatchRequiresABrandAndAMismatchedLink", () => {
    const context = messageContext(
      "Amazon: verify your account at https://amazon-verify.com/login",
    );
    const signals = detectAll(context);
    expect(idsOf(signals)).toContain("impersonation.brand_link_mismatch");
    for (const signal of signals) {
      expectSignalResolves(context, signal);
    }

    const official = messageContext(
      "Amazon: shop at https://www.amazon.in/",
    );
    expect(idsOf(detectAll(official))).not.toContain(
      "impersonation.brand_link_mismatch",
    );
  });

  it("freemailCorporateClaimUsesFromHeaderEvidence", () => {
    const context = emailContext(
      [
        'From: "SBI Support" <sbi.help@gmail.com>',
        "Subject: KYC pending",
        "",
        "Update now.",
      ].join("\r\n"),
    );
    const signals = detectAll(context);
    const signal = signals.find(
      (candidate) =>
        candidate.id === "impersonation.freemail_corporate_claim",
    );
    expect(signal).toBeDefined();
    expect(
      signal?.evidence.some(
        (evidence) =>
          evidence.kind === "email_header" && evidence.field === "from",
      ),
    ).toBe(true);

    for (const candidate of signals) {
      expectSignalResolves(context, candidate);
    }
  });

  it("replyToMismatchUsesBothHeaderSpans", () => {
    const context = emailContext(
      [
        "From: alerts@secure-bank.example",
        "Reply-To: help@other.example",
        "Subject: Account notice",
        "",
        "Body",
      ].join("\r\n"),
    );
    const signals = detectAll(context);
    const signal = signals.find(
      (candidate) => candidate.id === "impersonation.reply_to_mismatch",
    );
    expect(signal).toBeDefined();
    expect(
      signal?.evidence.some(
        (evidence) =>
          evidence.kind === "email_header" && evidence.field === "from",
      ),
    ).toBe(true);
    expect(
      signal?.evidence.some(
        (evidence) =>
          evidence.kind === "email_header" && evidence.field === "reply_to",
      ),
    ).toBe(true);

    for (const candidate of signals) {
      expectSignalResolves(context, candidate);
    }
  });

  it("authorityAndDigitalArrestClaimsFireWithEvidence", () => {
    const cases = [
      {
        text: "Official notice from the Income Tax Department.",
        expected: "impersonation.authority_claim",
      },
      {
        text: "This is a digital arrest notice. A CBI officer will call you.",
        expected: "impersonation.digital_arrest",
      },
    ] as const;

    for (const testCase of cases) {
      const context = messageContext(testCase.text);
      const signals = detectAll(context);
      expect(idsOf(signals), testCase.text).toContain(testCase.expected);
      for (const signal of signals) {
        expectSignalResolves(context, signal);
      }
    }
  });

  it("benignBrandMentionWithoutAMismatchDoesNotFire", () => {
    const text = "Amazon order shipped. Track it in the app.";
    expect(detectAll(messageContext(text))).toEqual([]);
  });
});
