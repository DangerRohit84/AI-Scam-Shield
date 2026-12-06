import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("financial detector", () => {
  it("financialSignalsFireWithExactEvidence", () => {
    const cases = [
      {
        text: "You have won a prize. Pay the processing fee to claim it.",
        expected: ["financial.prize_claim", "financial.upfront_fee"],
      },
      {
        text: "Guaranteed returns of 100% in 30 days.",
        expected: ["financial.guaranteed_returns"],
      },
      {
        text: "Your income tax refund is pending.",
        expected: ["financial.refund_lure"],
      },
      {
        text: "Your parcel is held. Pay the courier fee.",
        expected: ["financial.toll_or_courier_fee"],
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

  it("benignReceiptDoesNotEmitFinancialSignals", () => {
    const text =
      "Payment received. Order A1234. Total: Rs 499. Paid by card ending 4242. Thank you for shopping with Example Store.";
    expect(detectAll(messageContext(text))).toEqual([]);
  });

  it("negatedFeeStatementsDoNotEmitSignals", () => {
    const text = "There is no processing fee and no advance payment.";
    expect(idsOf(detectAll(messageContext(text)))).not.toContain(
      "financial.upfront_fee",
    );
  });
});
