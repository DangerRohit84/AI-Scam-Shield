import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("offer detector", () => {
  it("offerSignalsFireWithExactEvidence", () => {
    const cases = [
      {
        text: "Pay the processing fee to claim your prize.",
        expected: ["offer.pay_to_claim"],
      },
      {
        text: "Win a free iPhone today.",
        expected: ["offer.unrealistic_reward"],
      },
      {
        text: "Guaranteed job with no interview required.",
        expected: ["offer.guaranteed_job_high_pay"],
      },
      {
        text: "Join our trading group for a guaranteed investment.",
        expected: ["offer.unsolicited_investment"],
      },
      {
        text: "Flat 90% off everything.",
        expected: ["offer.implausible_discount"],
      },
    ] as const;

    for (const testCase of cases) {
      const context = messageContext(testCase.text, "offer");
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

  it("ordinaryDiscountDoesNotEmitImplausibleDiscount", () => {
    const context = messageContext(
      "Save 20% this week at our store.",
      "offer",
    );
    expect(idsOf(detectAll(context))).not.toContain(
      "offer.implausible_discount",
    );
  });
});
