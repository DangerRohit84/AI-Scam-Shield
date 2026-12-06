# ADR-0005: Node-core safe URL fetcher with DNS pinning and redirect revalidation

## Context

Scanning a user-supplied URL is an SSRF risk. A naive `fetch` can reach localhost, private networks, cloud metadata, or an internal service via DNS tricks or redirects. The feature also needs bounded time, size, and redirect behavior to avoid resource abuse.

## Decision

Use a Node-runtime URL pipeline with:

- scheme/port/userinfo policy;
- IPv4/IPv6 private, loopback, link-local, carrier-grade NAT, multicast, unspecified, documentation, and reserved range blocks;
- validation of every resolved address and connection to the validated address while preserving Host/TLS server name;
- redirect revalidation with a cap and scheme-downgrade rejection;
- total timeout, response byte cap, content-type limits, and streaming stop at the cap;
- parse5 extraction with no JavaScript execution.

Failures are converted to explicit `blocked`/`failed` result states; lexical signals remain.

## Alternatives considered

- Standard `fetch` after hostname checks only: vulnerable to DNS rebinding and redirects.
- Browser/headless fetch: executes untrusted code, large attack surface, unsuitable for serverless.
- Third-party URL scanner: adds a data-sharing dependency, cost, and another trust boundary.

## Consequences

- URL analysis degrades honestly when a site is unreachable or blocked.
- The IP policy requires maintenance and table-driven tests across address forms.
- Pinned connections are lower-level than `fetch`; the adapter is isolated and tested with fake DNS/transport.
- Some legitimate sites/CDNs may be blocked conservatively; the UI explains the limitation.

## Revisit trigger

Revisit if a platform provider offers a verified SSRF-safe fetcher with equivalent guarantees, or if a new address family/proxy behavior is introduced.
