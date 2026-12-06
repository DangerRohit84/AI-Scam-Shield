import { describe, expect, it } from "vitest";

import {
  selectActions,
  selectReportLinks,
  selectVerificationSteps,
} from "../../src/domain/analysis/actions";
import { getSignalDefinition } from "../../src/domain/analysis/signal-defs";
import { REPORT_LINKS } from "../../src/content/report-links";
import type {
  Action,
  RiskLevel,
  Signal,
  SignalFamily,
  VerificationStep,
} from "../../src/domain/schemas/result";

const QUOTE = "quoted pattern";

function makeSignal(
  id: string,
  family: SignalFamily,
  severity: number,
): Signal {
  const definition = getSignalDefinition(id);
  return {
    id,
    family,
    severity,
    title: definition.title,
    explanation: definition.explanation,
    evidence: [
      {
        kind: "text_span",
        source: "input",
        start: 0,
        end: QUOTE.length,
        quote: QUOTE,
      },
    ],
    tacticIds: [...definition.tacticIds],
  };
}

function ids(actions: readonly Action[]): string[] {
  return actions.map((action) => action.id);
}

function verificationIds(steps: readonly VerificationStep[]): string[] {
  return steps.map((step) => step.id);
}

describe("actions and report links", () => {
  it("actionsAreLevelAndFamilyAppropriate", () => {
    const credential = makeSignal(
      "credential.otp_request",
      "credential_request",
      5,
    );
    const url = makeSignal("url.http_not_https", "url_domain", 3);
    const financial = makeSignal(
      "financial.upfront_fee",
      "financial_lure",
      5,
    );
    const offer = makeSignal("offer.pay_to_claim", "offer_anomaly", 4);
    const social = makeSignal("tactic.secrecy", "manipulation_tactic", 4);
    const impersonation = makeSignal(
      "impersonation.digital_arrest",
      "impersonation",
      5,
    );

    const credentialActions = selectActions(
      "high",
      [credential],
      "message",
    );
    expect(ids(credentialActions)).toContain(
      "action.do_not_share_credentials",
    );

    const urlActions = selectActions("caution", [url], "message");
    expect(ids(urlActions)).toContain("action.do_not_tap_link");

    const urlModeActions = selectActions("low", [], "url");
    expect(ids(urlModeActions)).toContain("action.do_not_tap_link");

    const financialActions = selectActions(
      "high",
      [financial, offer],
      "offer",
    );
    expect(ids(financialActions)).toContain("action.do_not_pay_fee");

    const socialActions = selectActions(
      "high",
      [social, impersonation],
      "message",
    );
    expect(ids(socialActions)).toContain("action.do_not_isolate");

    for (const level of ["high", "critical"] as const) {
      const actions = selectActions(level, [credential], "message");
      expect(ids(actions)).toContain("action.second_channel");
    }
    expect(ids(selectActions("high", [credential], "message"))).toContain(
      "action.report_and_protect",
    );
    expect(
      ids(selectActions("caution", [credential], "message")),
    ).not.toContain("action.report_and_protect");

    const lowActions = selectActions("low", [], "message");
    const lowText = lowActions
      .map((action) => `${action.title} ${action.detail}`)
      .join(" ");
    expect(lowText).toMatch(/not a guarantee/i);
    expect(lowText.toLowerCase()).not.toMatch(/\bsafe\b/);

    const allLevels: readonly RiskLevel[] = [
      "low",
      "caution",
      "high",
      "critical",
    ];
    for (const level of allLevels) {
      const actions = selectActions(
        level,
        [credential, url, financial, social, impersonation],
        "message",
      );
      expect(actions.length).toBeGreaterThanOrEqual(1);
      expect(actions.length).toBeLessThanOrEqual(6);
      expect(new Set(ids(actions)).size).toBe(actions.length);
      for (const action of actions) {
        expect(action.priority).toBeGreaterThanOrEqual(1);
        expect(action.priority).toBeLessThanOrEqual(5);
        expect(action.title.length).toBeLessThanOrEqual(90);
        expect(action.detail.length).toBeLessThanOrEqual(400);
        expect(action.id.length).toBeLessThanOrEqual(64);
      }
      const steps = selectVerificationSteps(level, [], "message");
      expect(steps.length).toBeGreaterThanOrEqual(1);
      expect(steps.length).toBeLessThanOrEqual(5);
    }

    const ordered = selectActions("critical", [credential, url], "message");
    for (let index = 1; index < ordered.length; index += 1) {
      const previous = ordered[index - 1];
      const current = ordered[index];
      if (previous === undefined || current === undefined) {
        continue;
      }
      expect(previous.priority).toBeLessThanOrEqual(current.priority);
    }

    // Verification steps are static, bounded, and never point at message
    // contact data or user URLs.
    for (const level of allLevels) {
      const steps = selectVerificationSteps(
        level,
        [credential, url, financial, social],
        "email",
      );
      expect(steps.length).toBeGreaterThanOrEqual(1);
      expect(steps.length).toBeLessThanOrEqual(5);
      const text = steps
        .map((step) => `${step.title} ${step.detail} ${step.safetyNote ?? ""}`)
        .join(" ");
      expect(text).not.toMatch(/https?:\/\//i);
      expect(text).not.toMatch(/@/);
      for (const step of steps) {
        expect(step.title.length).toBeLessThanOrEqual(90);
        expect(step.detail.length).toBeLessThanOrEqual(400);
        expect((step.safetyNote ?? "").length).toBeLessThanOrEqual(240);
      }
      expect(verificationIds(steps).length).toBeGreaterThan(0);
    }

    const urlSteps = selectVerificationSteps("high", [url], "url");
    expect(verificationIds(urlSteps)).toContain("verify.manual_address");
  });

  it("reportLinksAreStaticAllowlistedAndSafe", () => {
    const high = selectReportLinks("high");
    expect(high.map((link) => link.key)).toEqual([
      "in_cybercrime",
      "in_sancharsaathi",
      "global_safebrowsing",
    ]);
    expect(high.map((link) => link.jurisdiction)).toEqual([
      "IN",
      "IN",
      "GLOBAL",
    ]);

    const critical = selectReportLinks("critical");
    expect(critical.map((link) => link.key)).toEqual(
      high.map((link) => link.key),
    );

    const caution = selectReportLinks("caution");
    expect(caution.map((link) => link.key)).toEqual([
      "in_cybercrime",
      "global_safebrowsing",
    ]);

    expect(selectReportLinks("low")).toEqual([]);

    for (const level of [
      "low",
      "caution",
      "high",
      "critical",
    ] as const) {
      const links = selectReportLinks(level);
      for (const link of links) {
        expect(link.jurisdiction).not.toBe("US");
        expect(link.key).not.toBe("us_ftc");
        expect(link.key).not.toBe("us_ic3");
        expect(link.url).toBe(REPORT_LINKS[link.key].url);
        expect(link.url).toMatch(/^https:\/\//);
        expect(link.url.length).toBeLessThanOrEqual(500);
        expect(link.label.length).toBeLessThanOrEqual(90);
        expect(link.description.length).toBeLessThanOrEqual(240);
      }
    }

    // Every schema-valid key has one static entry; US entries stay available
    // for a future jurisdiction selector but are never selected in v1.
    expect(Object.keys(REPORT_LINKS).sort()).toEqual([
      "global_safebrowsing",
      "in_cybercrime",
      "in_sancharsaathi",
      "us_ftc",
      "us_ic3",
    ]);
    expect(REPORT_LINKS.us_ftc.jurisdiction).toBe("US");
    expect(REPORT_LINKS.us_ic3.jurisdiction).toBe("US");
  });
});
