/**
 * Security headers shared by the next.config baseline and the nonce CSP
 * middleware. This module is runtime-neutral so it can be imported by the Edge
 * middleware as well as Node configuration.
 */

const HSTS_VALUE = "max-age=63072000; includeSubDomains; preload";

const BASELINE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
} as const;

/** Static headers safe to set for every response, including static assets. */
export function baselineSecurityHeaders(
  isProduction: boolean,
): Record<string, string> {
  return {
    ...BASELINE_HEADERS,
    ...(isProduction ? { "Strict-Transport-Security": HSTS_VALUE } : {}),
  };
}

function safeNonce(nonce: string): string {
  return nonce.replace(/[^A-Za-z0-9+/=_-]/gu, "");
}

/**
 * Nonce-based CSP without script `unsafe-inline`/`unsafe-eval`. The nonce is
 * generated per request by middleware and forwarded to Next via the request
 * headers so framework scripts can be nonced.
 */
export function buildSecurityHeaders(
  nonce: string,
  isProduction: boolean,
): Record<string, string> {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${safeNonce(nonce)}' 'strict-dynamic'`,
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];

  if (isProduction) {
    directives.push("upgrade-insecure-requests");
  }

  return {
    "Content-Security-Policy": directives.join("; "),
    ...baselineSecurityHeaders(isProduction),
  };
}
