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
  function sentSnapshot(prompt: { readonly user: string }): {
    actions: Array<Record<string, unknown>>;
    verificationSteps: Array<Record<string, unknown>>;
    disclaimer: string;
    reportLinks?: unknown;
  } {
    const start = prompt.user.indexOf("<untrusted_snapshot>\n");
    const end = prompt.user.lastIndexOf("\n</untrusted_snapshot>");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);

    return JSON.parse(
      prompt.user.slice(start + "<untrusted_snapshot>\n".length, end),
    ) as {
      actions: Array<Record<string, unknown>>;
      verificationSteps: Array<Record<string, unknown>>;
      disclaimer: string;
      reportLinks?: unknown;
    };
  }

  it("sendsActionsVerificationAndDisclaimerWithoutTruncation", () => {
    const snapshot = buildSnapshot(buildResult());
    const prompt = buildWordingPrompt(snapshot);
    const sent = sentSnapshot(prompt);

    expect(sent.actions).toEqual(snapshot.assessment.actions);
    expect(sent.actions).toHaveLength(snapshot.assessment.actions.length);
    expect(sent.verificationSteps).toEqual(
      snapshot.assessment.verificationSteps,
    );
    expect(sent.verificationSteps).toHaveLength(
      snapshot.assessment.verificationSteps.length,
    );
    expect(sent.disclaimer).toBe(snapshot.assessment.disclaimer);
  });

  it("omitsReviewedReportLinksButNeverEmitsTheirUrls", () => {
    const snapshot = buildSnapshot(buildResult());
    const prompt = buildWordingPrompt(snapshot);

    expect(sentSnapshot(prompt).reportLinks).toBeUndefined();
    for (const link of snapshot.assessment.reportLinks) {
      expect(prompt.user).not.toContain(link.url);
      expect(prompt.user).not.toContain(link.label);
    }
  });

  it("redactsActionAndVerificationCopy", () => {
    const snapshot = buildSnapshot(buildResult());
    const assessment = structuredClone(snapshot.assessment);
    const action = assessment.actions[0];
    const step = assessment.verificationSteps[0];
    if (action === undefined || step === undefined) {
      throw new Error("expected actions and verification steps");
    }
    action.detail = "Open https://evil.example/action or mail bad@example.com";
    step.detail = "Never dial 203.0.113.9 or visit evil.example/step";

    const sent = sentSnapshot(
      buildWordingPrompt({ hash: snapshot.hash, assessment }),
    );

    expect(JSON.stringify(sent.actions)).toContain("[link omitted]");
    expect(JSON.stringify(sent.verificationSteps)).toContain("[link omitted]");
    expect(JSON.stringify(sent)).not.toMatch(
      /evil\.example|bad@example\.com|203\.0\.113\.9/u,
    );
  });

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
