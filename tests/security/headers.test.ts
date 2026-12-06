import { describe, expect, it } from "vitest";

import { buildSecurityHeaders } from "../../src/server/security/headers";

describe("security headers", () => {
  it("headersIncludeNonceCspHstsProdAndNoUnsafeScriptInline", () => {
    const development = buildSecurityHeaders("test-nonce", false);
    const csp = development["Content-Security-Policy"] ?? "";
    const scriptSrc = csp
      .split(";")
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith("script-src"));

    expect(scriptSrc).toBeDefined();
    expect(scriptSrc).toContain("'self'");
    expect(scriptSrc).toContain("'nonce-test-nonce'");
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");

    expect(development["Strict-Transport-Security"]).toBeUndefined();
    expect(development["X-Content-Type-Options"]).toBe("nosniff");
    expect(development["Referrer-Policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(development["Permissions-Policy"]).toContain("camera=()");
    expect(development["X-Frame-Options"]).toBe("DENY");
    expect(development["Cross-Origin-Opener-Policy"]).toBe("same-origin");

    const production = buildSecurityHeaders("prod-nonce", true);
    expect(production["Strict-Transport-Security"]).toMatch(
      /^max-age=\d{7,}; includeSubDomains; preload$/u,
    );
    expect(production["Content-Security-Policy"]).toContain(
      "'nonce-prod-nonce'",
    );
    expect(production["Content-Security-Policy"]).toContain(
      "upgrade-insecure-requests",
    );
  });
});
