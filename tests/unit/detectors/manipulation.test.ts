import { describe, expect, it } from "vitest";

import { detectAll } from "../../../src/domain/analysis/detectors";
import {
  expectSignalResolves,
  idsOf,
  messageContext,
} from "./test-context";

describe("manipulation detector", () => {
  it("manipulationSignalsFireWithExactEvidence", () => {
    const cases = [
      {
        text: "Keep this confidential and do not tell anyone.",
        expected: ["tactic.secrecy"],
      },
      {
        text: "We will take legal action if you do not pay.",
        expected: ["tactic.legal_threat"],
      },
      {
        text: "Your account will be frozen and you will lose access.",
        expected: ["tactic.fear"],
      },
      {
        text: "Limited time offer. Only today.",
        expected: ["tactic.scarcity"],
      },
      {
        text: "This is government approved and officially authorized.",
        expected: ["tactic.authority"],
      },
      {
        text: "Congratulations! You are selected as a lucky customer.",
        expected: ["tactic.flattery"],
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

  it("ordinaryNewsletterDoesNotEmitManipulationSignals", () => {
    const text =
      "Example Weekly: five practical tips for better focus, a note from our editor, and reader questions. Read the full issue online.";
    expect(detectAll(messageContext(text))).toEqual([]);
  });
});
