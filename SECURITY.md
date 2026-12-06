# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `1.x` (current v1) | Yes, with fixes on the default branch |
| Older snapshots and forks | No |

The app is a stateless educational tool. There is no account data, database, or stored scan to migrate.

## Reporting a vulnerability

Do not open a public issue with exploit details, submitted content, personal data, provider keys, or a live malicious URL.

Use GitHub's private vulnerability reporting for this repository:

1. Open the repository's **Security** tab.
2. Choose **Report a vulnerability**.
3. Include affected route/component, reproduction steps with fictional data, impact, and any suggested fix.

If private reporting is unavailable, contact the repository owner through the private channel listed on their GitHub profile. Do not invent or publish an email address. Do not test against third-party systems, real accounts, or live phishing pages.

## What to expect

- Acknowledgment target: 3 business days.
- Initial triage target: 7 business days.
- Fix or mitigation plan for confirmed high-impact issues: as soon as practical, with credit unless you request anonymity.
- This is a hackathon-scale project without a paid bounty or 24/7 on-call. Those limits are stated so expectations are honest.

## Safe harbor

Good-faith research that follows this policy is welcome. Do not:

- access, modify, or exfiltrate data that is not yours;
- run denial-of-service traffic, spam, or automated scanning against a deployment;
- use real personal data, real credentials, or live phishing infrastructure;
- publicly disclose an unresolved issue before a fix window is agreed.

If in doubt, report privately and stop.

## Security controls

| Area | Control |
| --- | --- |
| Input | Zod request schema, strict unknown-key rejection, 64 KiB body cap before JSON parse, text/URL caps, same-origin check, content-type check |
| Abuse | Per-IP analyze bucket, separate AI bucket, `Retry-After`, bounded URL work, one LLM attempt, daily and snapshot caps |
| SSRF | Scheme/port/userinfo blocks, private/reserved IPv4/IPv6 blocks, all-address DNS validation, pinned connection, redirect revalidation, response byte/time caps |
| XSS | React text rendering, no `dangerouslySetInnerHTML`, no user-controlled anchors, allowlisted report links, nonce CSP without script `unsafe-inline` |
| Prompt injection | Deterministic snapshot only, untrusted-data prompt, hash/score/level echo validation, known signal IDs, link/HTML/certainty/injection rejection, deterministic fields immutable |
| Headers | CSP, HSTS in production, nosniff, referrer policy, frame denial, permissions policy |
| Privacy | No accounts, cookies, analytics, storage APIs, or stored scans; sanitized logs; no request-body logging |
| Supply chain | Minimal dependencies, lockfile, `npm audit`, secret scan, client-bundle scan, no third-party CDN/fonts |
| Verification | Unit/component/API/property/security tests, Playwright and axe, coverage thresholds, CI gates |

Details: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/TESTING.md](docs/TESTING.md).

## Secrets

- Real provider keys are server-only environment variables. Never commit them or place them in `NEXT_PUBLIC_*`.
- `.env.example` contains placeholders only.
- Logs must never include message text, full URL, email, IP, prompt/completion, authorization headers, or cookies.
- If a key is exposed, revoke it at the provider first, then rotate the deployment environment. Treat the old key as compromised even if logs were scrubbed.

## Known limitations

- In-memory rate limits and caches are per process and reset on restart/deploy. They are not a distributed abuse defense.
- The app requires a server and network. It is not offline and is not a PWA.
- Heuristics are not proof. A low result is not a guarantee, and a blocked URL is not a judgement about the site.
- Optional AI output is wording only. It can fail or be unavailable; the deterministic result remains authoritative.
- Manual accessibility and Lighthouse checks must be recorded for the final release build; automated checks do not replace them.
