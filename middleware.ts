import { NextResponse, type NextRequest } from "next/server";

import { createNonce } from "./src/server/logging/redact";
import { buildSecurityHeaders } from "./src/server/security/headers";

/**
 * Add a fresh nonce CSP to every document request. The request header copy lets
 * Next.js nonce the framework scripts it renders; the response header enforces
 * the policy in the browser. Static assets keep the baseline headers from
 * next.config.ts.
 */
export function middleware(request: NextRequest): NextResponse {
  const nonce = createNonce();
  const securityHeaders = buildSecurityHeaders(
    nonce,
    process.env.NODE_ENV === "production",
  );
  const csp = securityHeaders["Content-Security-Policy"] ?? "";

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: { headers: requestHeaders },
  });
  response.headers.set("Content-Security-Policy", csp);

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
