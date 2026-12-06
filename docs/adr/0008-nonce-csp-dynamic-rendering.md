# ADR-0008: Nonce-based strict CSP and its dynamic-rendering trade-off

## Context

A strict CSP should block injected inline scripts and unexpected script origins. Nonces must match the actual script tags. Next.js can prerender pages, but a build-time HTML document cannot contain a per-request nonce.

## Decision

Generate a 128-bit nonce per request in `middleware.ts`, set it on the request and response, and use `script-src 'self' 'nonce-...' 'strict-dynamic'` without script `unsafe-inline` or `unsafe-eval`. Mark the root layout `export const dynamic = "force-dynamic"` so pages that render the app shell receive un-nonced script tags correctly. Keep baseline security headers in `next.config.ts`.

## Alternatives considered

- Hash-based CSP: requires enumerating every inline script and breaks with framework changes.
- `unsafe-inline` with a nonce fallback: browsers ignore the nonce when `unsafe-inline` is present in modern CSP, weakening the policy.
- Static HTML without nonce: observed hydration failure when scripts loaded without a nonce; not acceptable.
- Third-party CSP service: unnecessary dependency.

## Consequences

- All app-shell routes render dynamically; HTML/CDN caching is reduced. Static assets keep immutable caching.
- The origin server and function invocation handle more HTML rendering.
- Hydration works under the strict policy; E2E verifies pages after CSP enforcement.
- Performance budgets measure the rendered response and route-owned JS.

## Revisit trigger

Revisit if Next.js provides a supported per-request nonce injection for static output, or if dynamic rendering is measured as the dominant performance cost and a safe alternative exists. Any change must keep E2E hydration and header tests green.
