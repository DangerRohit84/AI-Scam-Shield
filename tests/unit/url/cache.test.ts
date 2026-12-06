import { describe, expect, it } from "vitest";

import type { PageContext } from "../../../src/domain/analysis/types";
import type { Signal } from "../../../src/domain/schemas/result";
import {
  hashUrlForKey,
  readCachedPage,
  toCachedPage,
  UrlPageCache,
  writeCachedPage,
} from "../../../src/server/url/cache";
import type { CachedPage } from "../../../src/server/url/cache";

function makeCachedPage(label: string): CachedPage {
  return {
    meta: { status: "success" },
    title: label,
    excerpts: [],
    formCounts: {
      password: 0,
      email: 0,
      hidden: 0,
    },
    warnings: [],
    pageSignals: [],
  };
}

function makeContext(overrides: Partial<PageContext> = {}): PageContext {
  return {
    finalUrl: "https://example.com/login",
    title: "Login",
    text: "Short page text.",
    formCounts: {
      password: 1,
      email: 0,
      hidden: 2,
    },
    warnings: [],
    ...overrides,
  };
}

describe("UrlPageCache", () => {
  it("cacheIsLruTtlAndSaltedHashKeyed", () => {
    let now = 1_000;
    const cache = new UrlPageCache({
      limit: 100,
      ttlMs: 60_000,
      now: () => now,
      salt: "process-salt-a",
    });
    const otherSaltCache = new UrlPageCache({
      limit: 100,
      ttlMs: 60_000,
      now: () => now,
      salt: "process-salt-b",
    });

    for (let index = 0; index < 100; index += 1) {
      const rawUrl = `https://example.com/${index}`;
      cache.set(cache.keyFor(rawUrl), makeCachedPage(String(index)));
    }

    // Access 0 so the least-recently-used entry becomes 1.
    cache.get(cache.keyFor("https://example.com/0"));
    cache.set(
      cache.keyFor("https://example.com/100"),
      makeCachedPage("100"),
    );

    expect(cache.get(cache.keyFor("https://example.com/1"))).toBeUndefined();
    expect(cache.get(cache.keyFor("https://example.com/0"))?.title).toBe("0");

    expect(cache.keyFor("HTTPS://EXAMPLE.COM:443/a/")).toBe(
      cache.keyFor("https://example.com/a/#section"),
    );
    expect(cache.keyFor("https://example.com/a")).not.toBe(
      otherSaltCache.keyFor("https://example.com/a"),
    );
    expect(hashUrlForKey("https://example.com/a", "salt")).toMatch(
      /^[0-9a-f]{64}$/,
    );

    now += 60_001;
    expect(cache.get(cache.keyFor("https://example.com/0"))).toBeUndefined();
  });

  it("cacheStoresNoRawUrlHtmlOrFullPageText", () => {
    const rawUrl = "https://private.example/scan?token=SECRET_URL_TOKEN";
    const rawHtml =
      "<html><body>RAW_HTML_MARKER <input type=password></body></html>";
    const fullText = "FULL_PAGE_TEXT_MARKER ".repeat(200);
    const context = makeContext({
      finalUrl: rawUrl,
      title: "Private page",
      text: fullText,
    });
    const signals: Signal[] = [
      {
        id: "page.brand_title_mismatch",
        family: "impersonation",
        severity: 4,
        title: "Page title names a brand on a different domain",
        explanation:
          "The page title names a known brand, but the page is not hosted on that brand's official domain.",
        evidence: [
          {
            kind: "page_excerpt",
            field: "title",
            quote: "Bounded title excerpt",
          },
        ],
        tacticIds: [],
      },
      {
        id: "page.form_action_cross_domain",
        family: "url_domain",
        severity: 3,
        title: "Form sends data to another domain",
        explanation:
          "A form on the page submits to a different registrable domain.",
        evidence: [
          {
            kind: "text_span",
            source: "page",
            start: 0,
            end: fullText.length,
            quote: fullText,
          },
        ],
        tacticIds: [],
      },
    ];

    const cached = toCachedPage(context, { status: "success" }, signals);
    const serialized = JSON.stringify(cached);

    expect(serialized).not.toContain(rawUrl);
    expect(serialized).not.toContain(rawHtml);
    expect(serialized).not.toContain(fullText);
    expect(serialized).not.toContain("<html");
    expect(cached.formCounts).toEqual(context.formCounts);
    expect(cached.warnings).toEqual(context.warnings);
    expect(cached.excerpts.length).toBeGreaterThan(0);
    expect(cached.excerpts.every((excerpt) => excerpt.length <= 160)).toBe(
      true,
    );
    expect(cached.pageSignals.length).toBe(2);
    for (const signal of cached.pageSignals) {
      for (const evidence of signal.evidence) {
        if (evidence.kind === "text_span") {
          expect(evidence.quote.length).toBeLessThanOrEqual(160);
        }
        if (evidence.kind === "page_excerpt") {
          expect(evidence.quote.length).toBeLessThanOrEqual(160);
        }
      }
    }
  });

  it("cacheFailureDoesNotBreakAnalysis", () => {
    const context = makeContext();
    const cached = toCachedPage(context, { status: "success" }, []);
    const throwingCache = {
      keyFor: () => {
        throw new Error("key failure");
      },
      get: () => {
        throw new Error("get failure");
      },
      set: () => {
        throw new Error("set failure");
      },
    } as unknown as UrlPageCache;

    expect(readCachedPage(throwingCache, "https://example.com")).toBeUndefined();
    expect(() =>
      writeCachedPage(throwingCache, "https://example.com", cached),
    ).not.toThrow();
    expect(cached.title).toBe("Login");
  });

  it("normalizes malformed keys and truncates surrogate-safe titles", () => {
    const now = 0;
    const cache = new UrlPageCache({
      limit: 2,
      ttlMs: 1_000,
      now: () => now,
      salt: "salt",
    });

    expect(() => cache.keyFor("http://[")).not.toThrow();
    const context = makeContext({
      title: `${"A".repeat(159)}\u{1f600}`,
    });
    const cached = toCachedPage(context, { status: "success" }, []);
    expect(cached.title?.isWellFormed()).toBe(true);
    expect(cached.title?.length).toBeLessThanOrEqual(160);
  });

  it("drops non-page, empty, and unsupported evidence while keeping safe excerpts", () => {
    const context = makeContext({ title: null });
    const signals: Signal[] = [
      {
        id: "page.brand_title_mismatch",
        family: "impersonation",
        severity: 4,
        title: "Title",
        explanation: "Explanation",
        evidence: [
          { kind: "text_span", source: "input", start: 0, end: 1, quote: "x" },
          { kind: "text_span", source: "page", start: 0, end: 1, quote: " " },
          { kind: "page_excerpt", field: "body", quote: "   " },
          { kind: "url_part", field: "full", start: 0, end: 5, value: "https" },
        ],
        tacticIds: [],
      },
      {
        id: "page.form_action_cross_domain",
        family: "url_domain",
        severity: 3,
        title: "Form",
        explanation: "Explanation",
        evidence: [
          { kind: "page_excerpt", field: "form", quote: "Form action targets a.example" },
          { kind: "page_excerpt", field: "form", quote: "Form action targets b.example" },
          { kind: "page_excerpt", field: "form", quote: "Form action targets c.example" },
          { kind: "page_excerpt", field: "form", quote: "Form action targets d.example" },
          { kind: "page_excerpt", field: "form", quote: "Form action targets e.example" },
          { kind: "page_excerpt", field: "form", quote: "Form action targets f.example" },
        ],
        tacticIds: [],
      },
    ];

    const cached = toCachedPage(context, { status: "success" }, signals);
    expect(cached.title).toBeNull();
    expect(cached.excerpts).toHaveLength(5);
    expect(cached.pageSignals).toHaveLength(2);
  });

  it("swallows cache get and set failures", () => {
    let fail = false;
    const cache = new UrlPageCache({
      limit: 1,
      ttlMs: 1_000,
      now: () => {
        if (fail) {
          throw new Error("clock failure");
        }
        return 0;
      },
      salt: "salt",
    });
    const key = cache.keyFor("https://example.com/");
    cache.set(key, makeCachedPage("ok"));
    fail = true;

    expect(cache.get(key)).toBeUndefined();
    expect(() => cache.set(key, makeCachedPage("again"))).not.toThrow();
  });
});
