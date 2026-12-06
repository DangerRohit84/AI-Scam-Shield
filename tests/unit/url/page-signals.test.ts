import { describe, expect, it } from "vitest";

import { analyzeText } from "../../../src/domain/analysis/engine";
import { MAX_QUOTE_CHARS } from "../../../src/domain/constants";
import type {
  PageContext,
  PageFormCounts,
} from "../../../src/domain/analysis/types";
import { detectPageSignals } from "../../../src/server/url/page-signals";

type ContextOverrides = {
  finalUrl?: string;
  title?: string | null;
  text?: string;
  formCounts?: PageFormCounts;
  warnings?: string[];
  formActions?: readonly string[];
};

function makeContext(overrides: ContextOverrides = {}): PageContext {
  const context: PageContext = {
    finalUrl: overrides.finalUrl ?? "https://example.com/login",
    title: overrides.title ?? null,
    text: overrides.text ?? "",
    formCounts: overrides.formCounts ?? {
      password: 0,
      email: 0,
      hidden: 0,
    },
    warnings: overrides.warnings ?? [],
  };

  if (overrides.formActions !== undefined) {
    context.formActions = overrides.formActions;
  }

  return context;
}

describe("detectPageSignals", () => {
  it("pageTextUsesSameDetectorsWithPageEvidence", () => {
    const context = makeContext({
      text: "Share the OTP now. Your account will be suspended today.",
    });
    const pageSignals = detectPageSignals(context);
    const textSignals = analyzeText({
      kind: "message",
      text: context.text,
    }).signals;

    const pageIds = new Set(pageSignals.map((signal) => signal.id));
    for (const signal of textSignals) {
      expect(pageIds.has(signal.id)).toBe(true);
    }

    expect(pageIds.has("credential.otp_request")).toBe(true);
    expect(pageIds.has("urgency.suspension_threat")).toBe(true);

    for (const signal of pageSignals) {
      for (const evidence of signal.evidence) {
        if (evidence.kind === "text_span") {
          expect(evidence.source).toBe("page");
        }
      }
    }
  });

  it("pageSignalsAreEvidenceBoundedAndExplained", () => {
    const context = makeContext({
      finalUrl: "https://hdfc-login.example/secure",
      title: "HDFC Bank - Login",
      text: "HDFC Bank account login",
      formCounts: {
        password: 1,
        email: 1,
        hidden: 6,
      },
      formActions: ["https://evil.example/collect"],
    });

    const signals = detectPageSignals(context);
    const ids = signals.map((signal) => signal.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        "page.brand_title_mismatch",
        "page.credential_form_mismatch",
        "page.form_action_cross_domain",
        "page.excessive_hidden_fields",
      ]),
    );

    for (const signal of signals) {
      expect(signal.explanation.length).toBeGreaterThan(0);
      expect(signal.evidence.length).toBeGreaterThan(0);

      for (const evidence of signal.evidence) {
        expect(evidence.kind).toBe("page_excerpt");
        if (evidence.kind === "page_excerpt") {
          expect(evidence.quote.length).toBeGreaterThan(0);
          expect(evidence.quote.length).toBeLessThanOrEqual(160);
        }
      }
    }
  });

  it("doesNotSignalOfficialDomainsOrSameSiteFormActions", () => {
    const context = makeContext({
      finalUrl: "https://www.hdfcbank.com/login",
      title: "HDFC Bank - Login",
      text: "HDFC Bank account login",
      formCounts: {
        password: 1,
        email: 1,
        hidden: 4,
      },
      formActions: ["https://secure.hdfcbank.com/auth"],
    });

    const ids = detectPageSignals(context).map((signal) => signal.id);

    expect(ids).not.toContain("page.brand_title_mismatch");
    expect(ids).not.toContain("page.credential_form_mismatch");
    expect(ids).not.toContain("page.form_action_cross_domain");
    expect(ids).not.toContain("page.excessive_hidden_fields");
  });

  it("doesNotInferIntentFromMissingJavaScriptContent", () => {
    const context = makeContext({
      warnings: [
        "The page had no readable static text; it may rely on JavaScript.",
      ],
    });

    expect(detectPageSignals(context)).toEqual([]);
  });

  it("returns no signals for malformed or non-http page URLs", () => {
    for (const finalUrl of ["ftp://example.com/page", "not a url"]) {
      const context = makeContext({
        finalUrl,
        title: "HDFC Bank - Login",
        text: "HDFC Bank account login",
        formCounts: { password: 1, email: 1, hidden: 0 },
        formActions: ["https://evil.example/collect"],
      });
      expect(detectPageSignals(context)).toEqual([]);
    }
  });

  it("uses the hostname when no registrable domain exists", () => {
    const context = makeContext({
      finalUrl: "http://intranet/login",
      title: "HDFC Bank - Login",
      formActions: ["https://evil.example/collect"],
    });

    expect(detectPageSignals(context).map((signal) => signal.id)).toContain(
      "page.form_action_cross_domain",
    );
  });

  it("credential mismatch uses body evidence when the title has no claim", () => {
    const context = makeContext({
      finalUrl: "https://hdfc-login.example/secure",
      title: null,
      text: "HDFC Bank account login",
      formCounts: { password: 1, email: 1, hidden: 0 },
    });

    const signals = detectPageSignals(context);
    const signal = signals.find(
      (candidate) => candidate.id === "page.credential_form_mismatch",
    );

    expect(signal?.evidence[0]).toMatchObject({
      kind: "page_excerpt",
      field: "body",
    });
  });

  it("ignores malformed and non-http form actions", () => {
    const context = makeContext({
      finalUrl: "https://hdfc-login.example/secure",
      formActions: ["http://[", "ftp://evil.example/collect"],
    });

    expect(detectPageSignals(context)).toEqual([]);
  });

  it("does not split a surrogate pair when quoting a long title", () => {
    const title = `HDFC Bank ${"A".repeat(MAX_QUOTE_CHARS - 11)}\u{1f600}`;
    const context = makeContext({
      finalUrl: "https://hdfc-login.example/secure",
      title,
    });

    const signal = detectPageSignals(context).find(
      (candidate) => candidate.id === "page.brand_title_mismatch",
    );

    expect(signal?.evidence[0]).toMatchObject({ kind: "page_excerpt" });
    if (signal?.evidence[0]?.kind === "page_excerpt") {
      expect(signal.evidence[0].quote.isWellFormed()).toBe(true);
    }
  });
});
