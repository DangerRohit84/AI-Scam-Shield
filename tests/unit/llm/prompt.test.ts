import { describe, expect, it } from "vitest";

import { buildWordingPrompt } from "../../../src/server/llm/prompt";
import type { DeterministicSnapshot } from "../../../src/server/llm/types";
import { buildResult, buildSnapshot } from "./test-helpers";

function snapshotWithEvidence(
  quote: string,
): DeterministicSnapshot {
  const snapshot = buildSnapshot(buildResult());
  const signal = snapshot.assessment.signals[0];
  if (signal === undefined) {
    throw new Error("expected the fixture to produce a signal");
  }

  const assessment = structuredClone(snapshot.assessment);
  assessment.signals = [
    {
      ...signal,
      evidence: [
        {
          kind: "text_span",
          source: "input",
          start: 0,
          end: quote.length,
          quote,
        },
      ],
    },
  ];

  return { hash: snapshot.hash, assessment };
}

describe("buildWordingPrompt", () => {
  it("redactsWhitespaceOnlyEvidenceInsteadOfSendingIt", () => {
    const prompt = buildWordingPrompt(snapshotWithEvidence("   "));
    expect(prompt.user).toContain("[redacted]");
    expect(prompt.user).not.toContain('"   "');
  });

  it("redactsUrlsEmailsAndIpv4FromEvidence", () => {
    const prompt = buildWordingPrompt(
      snapshotWithEvidence(
        "Mail victim.person@example.com or open https://evil.example/a?token=1 from 203.0.113.9",
      ),
    );

    expect(prompt.user).not.toMatch(/evil\.example|victim\.person|203\.0\.113\.9/u);
    expect(prompt.user).toContain("[link omitted]");
  });
});
