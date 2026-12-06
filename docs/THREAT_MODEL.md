# Threat Model

## Scope and method

This model covers the v1 web app, the `/api/analyze` and `/api/health` routes, the URL fetch pipeline, the optional LLM wording layer, and the static prevention pages. It excludes the hosting platform's physical and hypervisor controls, which are inherited from Vercel or Render.

Method: identify assets, actors, and trust boundaries; review each STRIDE category; record controls and residual risk. No control here depends on a secret in the browser.

## Assets

| Asset | Why it matters | Handling |
| --- | --- | --- |
| Submitted message, email, offer, or URL | Can contain personal or sensitive content | Processed in memory; never stored; redacted before logs or AI snapshot |
| Page content fetched from a URL | Untrusted HTML from the public internet | Bounded fetch, DNS pinning, redirect revalidation, parse5 extraction, no execution |
| Deterministic result | User-facing safety explanation | Authoritative; hash-bound; validated by schema |
| Optional AI provider key | Billing and provider access | Server-only env; never logged, returned, or bundled |
| Rate-limit and cache state | Abuse and cost control | In-memory, per instance, salted digests, bounded size/TTL |
| Static content and copy | Trust and legal exposure | Typed, reviewed fiction; reserved `.example` domains |

## Actors

- Anonymous visitor using the app as intended.
- Abuser sending crafted payloads, oversized bodies, SSRF targets, or traffic bursts.
- Malicious or compromised page at a fetched URL.
- Malicious or compromised LLM provider output.
- Platform operator with environment access.
- Accidental insider introducing copy or logging regressions.

## Trust boundaries

1. Browser to Next.js boundary: all request fields, headers, and body sizes are untrusted.
2. App to public internet boundary: every URL hostname, redirect, DNS answer, response byte, content type, and extracted string is untrusted.
3. App to LLM provider boundary: provider is untrusted for correctness and instructions; the snapshot is data, never instructions.
4. Server to log sink boundary: logs are treated as lower-trust and must not contain submission content.
5. Build to client bundle boundary: only public code and public env values may enter client chunks.

## STRIDE review

| Category | Example | Controls | Residual risk |
| --- | --- | --- | --- |
| Spoofing | Origin header forgery; provider impersonation via `LLM_BASE_URL` | Same-origin mutation check; allowlisted provider modes; TLS validation by fetch; no user-controlled base URL | A same-origin non-browser client can omit Origin; rate limits and body limits still apply |
| Tampering | Modified result, AI changes score, cache poisoning | Deterministic fields copied after AI; result Zod validation; canonical hash; cache keyed by salted URL digest and stores derived facts only | A compromised server process can alter responses; platform isolation is inherited |
| Repudiation | Abusive request with no trace | Sanitized request ID and event metadata; no content logging | No user identity means no accountability beyond platform logs |
| Information disclosure | Raw text in logs; key in client bundle; URL in cache | Redaction helper, key allowlist, no content fields, bundle scan, hashed cache keys, no-store API | Platform may retain network metadata per its policy |
| Denial of service | Huge body, many URLs, slow fetch, LLM cost burst | 64 KiB body cap before JSON parse, text/URL caps, URL count cap, total timeout, byte cap, redirect cap, per-IP buckets, AI daily cap, one attempt | In-memory limits are per instance and reset on restart; distributed abuse can exceed them |
| Elevation of privilege | SSRF to metadata/private networks; prompt injection asks for links or system behavior | Scheme/port/userinfo blocks, reserved/private IP blocks, all-address DNS validation, pinned IP, redirect revalidation, strict output schema and URL rejection | A DNS/network race outside the tested adapter could exist; conservative blocking and tests reduce it |
| XSS | Message contains script/event handler/SVG | React text rendering; no `dangerouslySetInnerHTML`; CSP nonce and no script `unsafe-inline`; evidence is rendered as text; tests include encoded variants | Browser extensions or platform injection are outside app control |
| CSRF | Cross-site POST triggers analysis or cost | Same-origin check, JSON content type, no cookies/credentials, no state-changing account action | Not applicable to read-only pages; API still rate-limited |
| Supply chain | Malicious dependency or leaked token | Small dependency set, lockfile, `npm audit`, secret scan, no third-party CDN or fonts | New upstream vulnerabilities require monitoring and updates |

## URL fetch and SSRF

The URL pipeline is the highest-risk surface. Controls:

- Accept only `http` and `https`; reject userinfo, non-default credentials, and unsupported ports.
- Reject localhost names, link-local, loopback, private, carrier-grade NAT, multicast, unspecified, documentation, and reserved ranges in IPv4 and IPv6, including mapped/compatible forms.
- Resolve every address and reject if any address is blocked. Connect to the validated address while preserving the Host header and TLS server name (pinned fetch).
- Revalidate each redirect target with the same policy and cap redirects. Reject scheme downgrade and cross-policy targets.
- Enforce one total timeout, a response byte cap, and content-type limits. Stream and stop at the cap.
- Never execute JavaScript, never use a browser fetcher, never follow `file:`, `data:`, `ftp:`, or `gopher:`.
- Extract text with parse5 in process; skip scripts/styles/templates; cap text and excerpt length.
- Surface `blocked` and `failed` as degraded evidence, not as a claim that the site is safe or malicious.

Tests: `tests/security/ssrf.test.ts`, `tests/unit/url/fetcher.test.ts`, `tests/unit/url/ip-guard.test.ts` (where present), and E2E URL-mode checks.

## Prompt injection and LLM output

- AI is opt-in before submit. No configuration means no call.
- The provider receives one immutable snapshot: hash, score, level, confidence, redacted signal facts, tactics, and category hints. Raw message, full URL, input metadata, and logs are not sent.
- The prompt labels the snapshot as untrusted data and instructs the model not to follow embedded instructions.
- Output must be strict JSON echoing the hash, score, and level, referencing only known signal IDs.
- Reject links, URLs, domains, email addresses, HTML/angle brackets, control/bidi characters, certainty claims, injection-like text, unknown IDs, wrong hash, wrong score/level, too-short/too-long text.
- Reconcile by copying the deterministic result and attaching only validated wording. A failure returns a fallback note and leaves the score unchanged.
- One analyze request creates at most one provider attempt; no retry, refetch, or second analyze call.

Tests: `tests/security/prompt-injection.test.ts`, `tests/unit/llm/validate.test.ts`, `tests/unit/llm/client.test.ts`, `tests/unit/llm/providers.test.ts`, `tests/e2e/ai-single-request.spec.ts`.

## XSS and content safety

- Every untrusted string is rendered as React text. User URLs are never turned into anchors.
- Only allowlisted report destinations become external links, with `rel="noopener noreferrer"` and clear labeling.
- `tests/security/xss.test.ts` and `tests/a11y/components.test.tsx` exercise payloads and render safety.
- `scripts/scan-dangerous-html.mjs` fails if `dangerouslySetInnerHTML` or inline event handlers appear in `src`.
- CSP blocks inline script and limits sources; nonce is per request.
- Copy checks reject prohibited positioning (installability, disconnected use, full-language claims, certainty, perfect-score claims) in `tests/docs/evidence.test.ts`.

## Privacy and logging

- No cookies, analytics, session replay, localStorage, sessionStorage, IndexedDB, or service worker.
- No stored scans. Results exist only in the response and the browser page state.
- Logs contain request ID, route, status, duration, and coarse error code. `sanitizeLogContext` removes sensitive keys and scrubs URLs, emails, IPs, and phone numbers from strings.
- Tests assert submitted markers never appear in captured logs.

## Residual risks

| Risk | Likelihood | Impact | Mitigation / decision |
| --- | --- | --- | --- |
| False positive or false negative from heuristics | Medium | High trust impact | Cautious wording, confidence, verification steps, no "safe" claim, curated corpus |
| DNS rebinding or network race outside adapter | Low | High | All-address validation, pinned connection, redirect revalidation, conservative blocks |
| In-memory limits bypassed across instances | Medium | Medium | Conservative caps, AI daily cap, documented limitation; shared store is future work |
| Provider returns subtle misleading wording | Medium | Medium | Schema/hash/claim checks, deterministic fields immutable, optional AI |
| Page is JS-only or blocks bots | High | Low | Degraded result with explicit note; lexical signals remain |
| Nonce CSP forces dynamic HTML | Medium | Low/medium | Small pages, static assets, measured budgets, ADR-0008 revisit trigger |
| Manual accessibility checks not recorded for the final build | Medium | Medium | Automated axe/keyboard evidence exists; manual items are marked pending in docs/ACCESSIBILITY.md |

## Review triggers

Review this model when adding accounts, storage, analytics, a new provider, a browser-side URL fetch, a shared rate-limit store, uploads/OCR, or any change to the URL policy or CSP.
