import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  extractPageContext,
  MAX_PAGE_TEXT_CHARS,
} from "../../../src/server/url/html-text";

const phishingHtml = readFileSync(
  new URL("../../fixtures/html/phishing-page.html", import.meta.url),
  "utf8",
);

const malformedHtml = readFileSync(
  new URL("../../fixtures/html/malformed-xss.html", import.meta.url),
  "utf8",
);

describe("extractPageContext", () => {
  it("extractsTextAndFormFactsWhileSkippingExecutableContent", () => {
    const context = extractPageContext(
      phishingHtml,
      "https://sbi-verify.example/login",
    );

    expect(context.finalUrl).toBe("https://sbi-verify.example/login");
    expect(context.title).toBe("State Bank of India - Verify your account");
    expect(context.text).toContain(
      "Your account will be suspended today. Share the OTP now.",
    );
    expect(context.text).not.toMatch(/\s{2,}/);
    expect(context.text).not.toContain("SCRIPT_MARKER");
    expect(context.text).not.toContain("STYLE_MARKER");
    expect(context.text).not.toContain("NOSCRIPT_MARKER");
    expect(context.text).not.toContain("TEMPLATE_MARKER");
    expect(context.text).not.toContain("SVG_MARKER");
    expect(context.formCounts).toEqual({
      password: 1,
      email: 1,
      hidden: 6,
    });
    expect(context.formActions).toEqual([
      "https://evil-collect.example/steal",
    ]);
    expect(context.warnings).toEqual([]);
  });

  it("malformedAndXssHtmlRemainsText", () => {
    const context = extractPageContext(
      malformedHtml,
      "https://broken.example/login",
    );

    expect(context.text).toContain("malformed text without a closing element");
    expect(context.text).toContain(
      "Literal markup stays text: <img src=x onerror=alert(1)>",
    );
    expect(context.text).not.toContain("SCRIPT_MARKER");
    expect(context.text).not.toContain("SVG_MARKER");
    expect(context.text).not.toMatch(/<script/i);
    expect(context.text).not.toMatch(/<svg/i);
    expect(context.title).toContain("<img src=x onerror=alert(1)>");
  });

  it("capsExtractedTextAtTheDocumentedLimit", () => {
    const html = `<html><body>${"A ".repeat(
      Math.ceil(MAX_PAGE_TEXT_CHARS / 2) + 100,
    )}</body></html>`;

    const context = extractPageContext(html, "https://example.com/long");

    expect(context.text.length).toBeLessThanOrEqual(MAX_PAGE_TEXT_CHARS);
    expect(context.text.length).toBeGreaterThan(0);
    expect(context.warnings.some((warning) =>
      /truncated/i.test(warning),
    )).toBe(true);
  });

  it("warnsWhenTheStaticPageHasNoReadableText", () => {
    const context = extractPageContext(
      "<html><head><title>App</title></head><body><script>boot()</script></body></html>",
      "https://app.example/",
    );

    expect(context.text).toBe("");
    expect(context.title).toBe("App");
    expect(context.warnings.some((warning) =>
      /JavaScript|partially readable/i.test(warning),
    )).toBe(true);
  });
});
