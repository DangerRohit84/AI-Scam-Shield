// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import path from "node:path";
import { createElement } from "react";

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ResultView } from "../../src/components/result/ResultView";
import { buildSecurityHeaders } from "../../src/server/security/headers";
import { createNonce } from "../../src/server/logging/redact";
import { makeUnsafeResult } from "../helpers/result-fixture";

const PAYLOAD = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';

describe("XSS defense", () => {
  it("xssPayloadsRemainTextAndCspBlocksInlineScript", () => {
    const result = makeUnsafeResult({
      headline: PAYLOAD,
      summary: PAYLOAD,
      signals: [
        {
          id: "credential.otp_request",
          family: "credential_request",
          severity: 5,
          title: PAYLOAD,
          explanation: PAYLOAD,
          evidence: [
            {
              kind: "text_span",
              source: "input",
              start: 0,
              end: PAYLOAD.length,
              quote: PAYLOAD,
            },
            {
              kind: "email_header",
              field: "subject",
              start: 0,
              end: PAYLOAD.length,
              quote: PAYLOAD,
            },
            {
              kind: "page_excerpt",
              field: "title",
              quote: PAYLOAD,
            },
            {
              kind: "url_part",
              field: "full",
              start: 0,
              end: PAYLOAD.length,
              value: PAYLOAD,
            },
          ],
          tacticIds: ["tactic.secrecy"],
        },
      ],
      tactics: [
        {
          id: "tactic.secrecy",
          label: PAYLOAD,
          description: PAYLOAD,
          signalIds: ["credential.otp_request"],
        },
      ],
      actions: [
        {
          id: "action.do_not_share_credentials",
          priority: 1,
          kind: "immediate",
          title: PAYLOAD,
          detail: PAYLOAD,
        },
      ],
      verificationSteps: [
        {
          id: "verify.official_app",
          title: PAYLOAD,
          detail: PAYLOAD,
        },
      ],
      aiExplanation: {
        status: "used",
        text: PAYLOAD,
        basedOnResultHash: "a".repeat(64),
      },
    });

    const { container, unmount } = render(
      createElement(ResultView, { result, onReset: () => undefined }),
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("svg[onload]")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
    expect(container.textContent).toContain("<img");
    expect((window as unknown as { __xss?: unknown }).__xss).toBeUndefined();

    const anchors = Array.from(container.querySelectorAll("a"));
    for (const anchor of anchors) {
      expect(anchor.getAttribute("href") ?? "").not.toContain("evil.example");
      expect(anchor.getAttribute("href") ?? "").not.toContain("javascript:");
    }
    unmount();

    const scriptPath = path.join(process.cwd(), "scripts", "scan-dangerous-html.mjs");
    const output = execFileSync(process.execPath, [scriptPath], {
      encoding: "utf8",
    });
    expect(output).toMatch(/no dangerous html/iu);

    const nonce = createNonce();
    const csp =
      buildSecurityHeaders(nonce, true)["Content-Security-Policy"] ?? "";
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/u);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/u);
  });
});
