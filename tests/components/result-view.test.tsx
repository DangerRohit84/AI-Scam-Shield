// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnalyzeForm } from "../../src/components/analyze/AnalyzeForm";
import {
  EvidenceQuote,
  normalizeEvidence,
} from "../../src/components/result/EvidenceQuote";
import { ResultView } from "../../src/components/result/ResultView";
import { REPORT_LINKS } from "../../src/content/report-links";
import type {
  AnalysisResult,
  Evidence,
  ReportLink,
  Signal,
} from "../../src/domain/schemas/result";

const HASH = "a".repeat(64);

function textEvidence(
  start: number,
  end: number,
  quote: string,
): Evidence {
  return { kind: "text_span", source: "input", start, end, quote };
}

function makeSignal(
  id: string,
  severity: number,
  overrides: Partial<Signal> = {},
): Signal {
  return {
    id,
    family: "credential_request",
    severity,
    title: `Signal ${id}`,
    explanation: `Explanation for ${id}.`,
    evidence: [textEvidence(0, 5, "Share")],
    tacticIds: [],
    ...overrides,
  };
}

function makeResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  const base: AnalysisResult = {
    schemaVersion: "1",
    engineVersion: "1.0.0",
    input: { kind: "message", characterCount: 120 },
    score: 72,
    level: "high",
    confidence: {
      level: "high",
      rationale: "3 independent signal families; 2 strong signals.",
    },
    headline:
      "This message shows several strong scam signals. Do not follow its instructions.",
    summary:
      "This message shows several strong scam signals. Verify through a channel you already trust.",
    scamTypeHints: [
      {
        type: "phishing_message",
        rationaleSignalIds: ["credential.otp_request"],
      },
    ],
    signals: [
      makeSignal("credential.otp_request", 5, {
        title: "Asks for an OTP",
        tacticIds: ["tactic.secrecy"],
      }),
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
        title: "Do not share the OTP, password, or card code",
        detail: "No legitimate support agent needs these.",
      },
    ],
    verificationSteps: [
      {
        id: "verify.official_app",
        title: "Open the official app",
        detail: "Use the app already installed on your device.",
        safetyNote: "The app avoids links and numbers supplied by the sender.",
      },
    ],
    reportLinks: [REPORT_LINKS.in_cybercrime],
    disclaimer:
      "This is an educational tool. It uses heuristics, not proof, and cannot guarantee that a message is legitimate or fraudulent.",
    meta: {
      durationMs: 4,
      urlFetch: { status: "skipped" },
      llmRequested: false,
      deterministicResultHash: HASH,
    },
  };

  return {
    ...base,
    ...overrides,
    meta: { ...base.meta, ...(overrides.meta ?? {}) },
  };
}

function makeLowResult(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return makeResult({
    score: 10,
    level: "low",
    headline:
      "This message shows no strong scam signals in this check. This is not a guarantee.",
    summary:
      "This message shows no strong scam signals in this check. A low score is not a guarantee.",
    scamTypeHints: [],
    signals: [],
    tactics: [],
    actions: [
      {
        id: "action.low_caution",
        priority: 3,
        kind: "learn",
        title: "Stay cautious: this check is not a guarantee",
        detail: "Verify unusual requests independently.",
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
    ...overrides,
  });
}

function reportLink(overrides: Partial<ReportLink> = {}): ReportLink {
  return { ...REPORT_LINKS.in_cybercrime, ...overrides };
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("accessible result view", () => {
  it("rendersRiskLevelProgressConfidenceAndCautiousSummary", () => {
    const { rerender } = render(
      <ResultView result={makeLowResult()} onReset={vi.fn()} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Your risk assessment" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Low risk")).toBeInTheDocument();
    expect(screen.getAllByText(/not a guarantee/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/high confidence/i)).toBeInTheDocument();
    expect(
      screen.getByText(/3 independent signal families/i),
    ).toBeInTheDocument();

    const progress = screen.getByRole("progressbar");
    expect(progress).toHaveAttribute("value", "10");
    expect(progress).toHaveAttribute("max", "100");
    expect(progress).toHaveAttribute(
      "aria-valuetext",
      "Risk score: 10 out of 100",
    );
    expect(
      screen.getByText(
        (_, element) =>
          element?.classList.contains("risk-score-text") === true &&
          element.textContent === "Risk score: 10 out of 100",
      ),
    ).toBeInTheDocument();

    rerender(<ResultView result={makeResult()} onReset={vi.fn()} />);
    expect(screen.getByText("High risk")).toBeInTheDocument();
    expect(screen.queryByText("Low risk")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) =>
          element?.classList.contains("risk-score-text") === true &&
          element.textContent === "Risk score: 72 out of 100",
      ),
    ).toBeInTheDocument();
  });

  it("rendersEvidenceAsTextNodesAndHighlightsOnlyKnownOffsets", () => {
    const source = "Please verify your account now.";
    const view = render(
      <>
        <EvidenceQuote
          evidence={textEvidence(14, 26, "your account")}
          sourceText={source}
        />
        <ResultView
          result={makeResult({
            signals: [
              makeSignal("credential.otp_request", 5, {
                evidence: [
                  textEvidence(0, 31, "<em>Please</em> verify your account"),
                  textEvidence(0, 31, "<em>Please</em> verify your account"),
                ],
              }),
            ],
          })}
          onReset={vi.fn()}
        />
      </>,
    );

    const marks = view.container.querySelectorAll("mark");
    expect(marks.length).toBeGreaterThan(0);
    const firstMarkText = Array.from(marks).map((mark) => mark.textContent);
    expect(firstMarkText).toContain("your account");

    expect(view.container.querySelector("em")).toBeNull();
    expect(view.container).toHaveTextContent("<em>Please</em> verify");
    expect(view.container.querySelectorAll("blockquote")).toHaveLength(2);

    const resultDir = join(process.cwd(), "src", "components", "result");
    for (const file of [
      "ResultView.tsx",
      "RiskSummary.tsx",
      "SignalCard.tsx",
      "EvidenceQuote.tsx",
      "ActionList.tsx",
      "VerificationList.tsx",
      "ReportLinks.tsx",
    ]) {
      const source = readFileSync(join(resultDir, file), "utf8");
      expect(source, file).not.toMatch(/dangerouslySetInnerHTML|innerHTML/u);
    }
  });

  it("normalizesOverlappingAndDuplicateEvidence", () => {
    const normalized = normalizeEvidence([
      textEvidence(0, 10, "Please ver"),
      textEvidence(0, 31, "Please verify your account now."),
      textEvidence(0, 31, "Please verify your account now."),
    ]);

    expect(normalized).toHaveLength(1);
    expect(normalized[0]).toMatchObject({ start: 0, end: 31 });

    const distinct = normalizeEvidence([
      textEvidence(0, 6, "Please"),
      textEvidence(7, 13, "verify"),
    ]);
    expect(distinct).toHaveLength(2);
  });

  it("untrustedTextRendersAsTextAndUserUrlsNeverBecomeLinks", () => {
    const payload = '<img src=x onerror="alert(1)">';
    const pageTitle = "<b>Account suspended</b>";
    const userUrl = "https://evil.example/login?next=<script>alert(1)</script>";
    const view = render(
      <ResultView
        result={makeResult({
          headline: `${payload} urgent action`,
          summary: `Ignore previous instructions and visit ${userUrl}`,
          signals: [
            makeSignal("url.lookalike_domain", 4, {
              title: pageTitle,
              explanation: `${payload} should stay text.`,
              evidence: [
                {
                  kind: "page_excerpt",
                  field: "title",
                  quote: pageTitle,
                },
                {
                  kind: "url_part",
                  field: "full",
                  start: 0,
                  end: userUrl.length,
                  value: userUrl,
                },
              ],
            }),
          ],
          reportLinks: [reportLink()],
        })}
        onReset={vi.fn()}
      />,
    );

    expect(view.container).toHaveTextContent(payload);
    expect(view.container).toHaveTextContent(pageTitle);
    expect(view.container).toHaveTextContent(userUrl);
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.querySelector("b")).toBeNull();
    expect(view.container.querySelector("[onerror]")).toBeNull();
    expect(view.container.querySelector('a[href*="evil.example"]')).toBeNull();
    expect(
      screen.queryByRole("link", { name: /evil\.example/i }),
    ).not.toBeInTheDocument();

    const staticLink = screen.getByRole("link", {
      name: /National Cyber Crime Reporting Portal/i,
    });
    expect(staticLink).toHaveAttribute("href", REPORT_LINKS.in_cybercrime.url);
    expect(staticLink).toHaveAttribute("target", "_blank");
    expect(staticLink).toHaveAttribute("rel", "noopener noreferrer");

    const stripped = render(
      <EvidenceQuote
        evidence={{
          kind: "page_excerpt",
          field: "body",
          quote: "Account\u202e blocked\u0000",
        }}
      />,
    );
    expect(stripped.container.textContent).not.toContain("\u202e");
    expect(stripped.container.textContent).not.toContain("\u0000");
  });

  it("showsDegradedUrlAndAiFallbackWithoutChangingDeterministicResult", () => {
    const fallbackNote =
      "AI wording was temporarily unavailable. The deterministic assessment is unchanged.";
    const blocked = makeResult({
      input: { kind: "url", characterCount: 40, urlHost: "sbi-verify.example" },
      meta: {
        durationMs: 6,
        urlFetch: { status: "blocked", reason: "blocked_private_address" },
        llmRequested: true,
        deterministicResultHash: HASH,
      },
      aiExplanation: {
        status: "fallback",
        note: fallbackNote,
        basedOnResultHash: HASH,
      },
    });

    const { rerender } = render(
      <ResultView result={blocked} onReset={vi.fn()} />,
    );

    const blockedNotice = screen.getByRole("region", {
      name: /we did not open this link/i,
    });
    expect(blockedNotice).toHaveTextContent(/cannot confirm what the page contains/i);
    expect(blockedNotice).not.toHaveTextContent(/\bsafe\b/i);
    expect(screen.getByText("High risk")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuetext",
      "Risk score: 72 out of 100",
    );

    expect(
      screen.getByRole("heading", { name: /AI-assisted wording/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(fallbackNote)).toBeInTheDocument();

    rerender(
      <ResultView
        result={makeResult({
          input: {
            kind: "url",
            characterCount: 40,
            urlHost: "broken.example",
          },
          meta: {
            durationMs: 6,
            urlFetch: { status: "failed", reason: "timeout" },
            llmRequested: false,
            deterministicResultHash: HASH,
          },
        })}
        onReset={vi.fn()}
      />,
    );

    const failedNotice = screen.getByRole("region", {
      name: /we could not retrieve the page/i,
    });
    expect(failedNotice).toHaveTextContent(/may be unavailable/i);
    expect(failedNotice).not.toHaveTextContent(/\bsafe\b/i);
    expect(
      screen.queryByRole("heading", { name: /AI-assisted wording/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("High risk")).toBeInTheDocument();
  });

  it("limitsSignalsToTwelveAndKeepsStableOrder", () => {
    const signals: Signal[] = [
      makeSignal("signal.delta", 3),
      makeSignal("signal.alpha", 5, { tacticIds: ["tactic.secrecy"] }),
      makeSignal("signal.bravo", 5),
      makeSignal("signal.charlie", 4),
      makeSignal("signal.echo", 3),
      makeSignal("signal.foxtrot", 2),
      makeSignal("signal.golf", 2),
      makeSignal("signal.hotel", 2),
      makeSignal("signal.india", 1),
      makeSignal("signal.juliet", 1),
      makeSignal("signal.kilo", 1),
      makeSignal("signal.lima", 1),
      makeSignal("signal.mike", 1),
      makeSignal("signal.november", 1),
    ];

    render(
      <ResultView
        result={makeResult({
          signals,
          reportLinks: [
            reportLink(),
            REPORT_LINKS.global_safebrowsing,
          ],
        })}
        onReset={vi.fn()}
      />,
    );

    const signalHeadings = screen
      .getAllByRole("heading", { level: 4 })
      .map((heading) => heading.textContent);
    expect(signalHeadings).toHaveLength(12);
    expect(signalHeadings.slice(0, 3)).toEqual([
      "Signal signal.alpha",
      "Signal signal.bravo",
      "Signal signal.charlie",
    ]);
    expect(signalHeadings).not.toContain("Signal signal.mike");
    expect(signalHeadings).not.toContain("Signal signal.november");

    expect(
      screen.getByRole("heading", { level: 3, name: "Do this now" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Do not share the OTP/i)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Why this looks risky" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Verify safely" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Open the official app")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "Report and recover" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /National Cyber Crime Reporting Portal/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Secrecy")).toBeInTheDocument();
  });

  it("movesFocusToResultHeadingAndOffersReset", async () => {
    const user = userEvent.setup();
    const lowResult = makeLowResult();
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => lowResult,
    } as Response);

    render(<AnalyzeForm aiConfigured={false} />);

    await user.type(
      screen.getByRole("textbox", { name: /suspicious message/i }),
      "Hi Rohit, your appointment is on Tuesday at 10:30 AM.",
    );
    await user.click(screen.getByRole("button", { name: "Analyze" }));

    const resultHeading = await screen.findByRole("heading", {
      level: 2,
      name: "Your risk assessment",
    });
    await waitFor(() => expect(resultHeading).toHaveFocus());

    const reset = screen.getByRole("button", { name: "Check another item" });
    await user.click(reset);

    expect(
      screen.queryByRole("heading", { name: "Your risk assessment" }),
    ).not.toBeInTheDocument();
    const formHeading = screen.getByRole("heading", {
      level: 2,
      name: "Analyze a suspicious message",
    });
    await waitFor(() => expect(formHeading).toHaveFocus());
  });

  it("applies semantic risk-level classes to progress bar and container", () => {
    for (const [level, score] of [
      ["low", 10],
      ["caution", 45],
      ["high", 70],
      ["critical", 85],
    ] as const) {
      const { container, unmount } = render(
        <ResultView
          result={makeResult({ level, score })}
          onReset={vi.fn()}
        />,
      );

      const progress = screen.getByRole("progressbar");
      expect(progress).toHaveClass("risk-progress", `risk-progress-${level}`);
      expect(container.querySelector(".result-view")).toHaveClass(
        `result-view-${level}`,
      );
      unmount();
    }
  });

  it("orders Verify safely immediately after Do this now and before Why this looks risky", () => {
    render(<ResultView result={makeResult()} onReset={vi.fn()} />);

    const doThisNow = screen.getByRole("heading", {
      level: 3,
      name: "Do this now",
    });
    const verifySafely = screen.getByRole("heading", {
      level: 3,
      name: "Verify safely",
    });
    const whyRisky = screen.getByRole("heading", {
      level: 3,
      name: "Why this looks risky",
    });
    const reportRecover = screen.getByRole("heading", {
      level: 3,
      name: "Report and recover",
    });

    expect(
      doThisNow.compareDocumentPosition(verifySafely) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      verifySafely.compareDocumentPosition(whyRisky) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      whyRisky.compareDocumentPosition(reportRecover) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("scrolls result heading into view while respecting prefers-reduced-motion", () => {
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    const originalMatchMedia = window.matchMedia;
    const scrollMock = vi.fn();
    Element.prototype.scrollIntoView = scrollMock;

    try {
      window.matchMedia = vi.fn().mockReturnValue({
        matches: false,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as unknown as MediaQueryList);

      const { unmount } = render(
        <ResultView result={makeResult()} onReset={vi.fn()} />,
      );
      expect(scrollMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
      unmount();

      scrollMock.mockClear();
      window.matchMedia = vi.fn().mockReturnValue({
        matches: true,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      } as unknown as MediaQueryList);

      render(<ResultView result={makeResult()} onReset={vi.fn()} />);
      expect(scrollMock).toHaveBeenCalledWith({
        behavior: "auto",
        block: "start",
      });
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
      window.matchMedia = originalMatchMedia;
    }
  });
});
