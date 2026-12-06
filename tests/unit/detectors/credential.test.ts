import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("credential detector", () => {
  it("credentialSignalsFireWithExactEvidence", () => {
    const cases = [
      {
        text: "Please share your OTP with our support team.",
        expected: "credential.otp_request",
      },
      {
        text: "Enter your password to continue.",
        expected: "credential.password_request",
      },
      {
        text: "Send your card number and CVV immediately.",
        expected: "credential.card_details",
      },
      {
        text: "Upload your Aadhaar card for KYC.",
        expected: "credential.identity_documents",
      },
      {
        text: "Verify your account at https://example.com/verify",
        expected: "credential.verify_account",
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

  it("accountVerificationNeedsALink", () => {
    const withoutLink = messageContext("Verify your account to continue.");
    expect(idsOf(detectAll(withoutLink))).not.toContain(
      "credential.verify_account",
    );

    const withLink = messageContext(
      "Verify your account at https://example.com/verify",
    );
    expect(idsOf(detectAll(withLink))).toContain(
      "credential.verify_account",
    );
  });

  it("negatedRequestsDoNotEmitCredentialSignals", () => {
    const negated = [
      "Never share your OTP with anyone.",
      "Do not share this code with anyone.",
      "You should not share your password with support.",
      "There is no processing fee.",
    ];

    for (const text of negated) {
      const ids = idsOf(detectAll(messageContext(text)));
      expect(ids, text).not.toContain("credential.otp_request");
      expect(ids, text).not.toContain("credential.password_request");
    }
  });

  it("benignOtpNotificationDoesNotEmitCredentialSignal", () => {
    const text =
      "Your one-time password is 482913. It expires in 10 minutes. Do not share this code with anyone. - Example Bank";
    expect(detectAll(messageContext(text))).toEqual([]);
  });
});
