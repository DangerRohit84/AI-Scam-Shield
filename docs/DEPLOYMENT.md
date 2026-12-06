# Deployment and Operations

## Status

No deployment has been performed. Deployment requires explicit user approval, a release gate, and a recorded rollback reference. This document describes the intended configuration and the checks to run after approval. It deliberately contains no production URL.

## Topology

- Primary: Vercel, Next.js App Router, Node.js runtime for `/api/analyze` and `/api/health`, automatic HTTPS.
- Fallback: Render Node web service with the same build/start commands and env contract.
- No database, queue, object storage, cron, or migration step. Rolling back is a stateless redeploy of a previous build.
- The platform URL is assigned at deploy time. Set `SITE_URL` only after the URL exists; do not commit it.

## Build and start

```bash
npm ci
npm run build
npm run start
```

- Node.js 22.12 or newer. The lockfile is authoritative.
- Vercel uses `vercel.json` and the Next.js framework preset.
- Render uses `render.yaml`: build `npm ci && npm run build`, start `npm start`, health check `/api/health`.
- A production build must succeed with no `LLM_*` variables. Missing LLM configuration disables AI; it must not break the deterministic path.
- Route duration must cover URL work and optional AI within one request. Set a platform-appropriate `maxDuration`; if the platform limit is lower, the URL/LLM timeouts must degrade to fallback rather than fail the deterministic result.

## Environment variables

All variables are optional unless the platform requires `NODE_ENV`. Missing or partial LLM variables disable AI and log a sanitized warning.

| Name | Required | Secret | Default | Purpose |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | platform | No | `production` | Runtime mode |
| `SITE_URL` | optional | No | platform URL | Metadata/canonical URL; set after deployment |
| `LLM_PROVIDER` | optional | No | unset | `gemini` or `openai-compatible`; all-or-none with key/model |
| `LLM_API_KEY` | optional | Yes | unset | Server-only provider key; never expose to the client |
| `LLM_MODEL` | optional | No | unset | Provider model ID; no invented default |
| `LLM_BASE_URL` | optional | No | provider default | OpenAI-compatible endpoint |
| `LLM_TIMEOUT_MS` | optional | No | `3500` | One-attempt abort timeout |
| `LLM_DAILY_LIMIT` | optional | No | `200` | Per-instance daily AI cap |
| `LLM_MAX_SNAPSHOT_CHARS` | optional | No | `12000` | Max serialized snapshot; over cap falls back, never truncates |
| `RATE_LIMIT_WINDOW_MS` | optional | No | `60000` | Bucket window |
| `RATE_LIMIT_ANALYZE_MAX` | optional | No | `20` | Analyze requests per window per IP |
| `RATE_LIMIT_AI_MAX` | optional | No | `5` | AI-enabled analyze requests per window per IP |
| `MAX_BODY_BYTES` | optional | No | `65536` | Hard request body cap before JSON parsing |
| `MAX_TEXT_CHARS` | optional | No | `20000` | Text contract cap |
| `MAX_URL_CHARS` | optional | No | `2048` | URL contract cap |
| `URL_FETCH_TIMEOUT_MS` | optional | No | `4000` | Total URL fetch timeout |
| `URL_FETCH_MAX_BYTES` | optional | No | `786432` | URL response byte cap |
| `URL_FETCH_MAX_REDIRECTS` | optional | No | `3` | Redirect cap |
| `URL_CACHE_TTL_MS` | optional | No | `60000` | Derived page-fact cache TTL |
| `LOG_LEVEL` | optional | No | `info` | Structured log level |

Never place a real key in `NEXT_PUBLIC_*`, source, docs, screenshots, or logs. Preview deployments may intentionally omit LLM configuration.

## Headers and caching

- `middleware.ts` sets a per-request nonce CSP with `script-src 'self' 'nonce-...' 'strict-dynamic'`, no script `unsafe-inline` or `unsafe-eval`, and `object-src 'none'`.
- `next.config.ts` sets baseline `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, and production `Strict-Transport-Security`.
- `/api/analyze` and `/api/health` return `Cache-Control: no-store`.
- Nonce CSP requires dynamic HTML for pages that render the app shell. Static assets remain immutably cached. This is the documented trade-off in [ADR-0008](adr/0008-nonce-csp-dynamic-rendering.md).
- `/api/analyze` accepts POST only; `/api/health` accepts GET only. No CORS wildcard.

## Health check

`GET /api/health` returns 200 JSON with `Cache-Control: no-store`:

```json
{
  "status": "ok",
  "engineVersion": "1.0.0",
  "llmConfigured": false,
  "timestamp": "2026-12-06T00:00:00.000Z"
}
```

The body contains no commit SHA, hostname, provider details, key material, or user data. The timestamp is generated per request.

## Pre-deploy gate

1. `npm run verify` passes: static checks, security scans, coverage thresholds, production build, Playwright, and axe.
2. `npm run smoke` configuration is reviewed, but smoke runs only after a deployment exists.
3. Dependency audit and client-bundle secret scan are clean.
4. Rollback reference is recorded: previous deployment ID/build, expected switch time, no migrations.
5. Explicit user approval is recorded in the release notes.

## Deploy steps (after approval)

### Vercel

1. Import the repository or use the existing project.
2. Confirm framework preset Next.js and the build/install commands from `vercel.json`.
3. Set env vars per environment. Leave LLM unset for previews unless intentionally testing a fake provider.
4. Deploy. Record deployment ID and URL outside the repository.
5. Set `SITE_URL` to the assigned URL if metadata needs it, then redeploy only if the change is required by the build.
6. Run smoke checks (below).

### Render fallback

1. Create a Web Service from the repository root.
2. Use `npm ci && npm run build` and `npm start`.
3. Set the same env vars; pin Node 22.12 or newer.
4. Health check path `/api/health`; no persistent disk.
5. Deploy and record the instance URL outside the repository.
6. Run smoke checks.

## Post-deploy smoke

```bash
npm run smoke -- https://<platform-host>
# After explicit approval for one billable AI request:
SMOKE_ALLOW_AI=1 npm run smoke -- https://<platform-host> --ai
```

Checks:

- `/api/health` returns 200, `status: ok`, no-store.
- `/` returns 200 and the product heading.
- Text analysis returns a complete result with a level, actions, and evidence.
- A blocked private URL returns a degraded result with a "did not open" note and no fetch.
- CSP contains a nonce and `strict-dynamic`; HSTS is present on the HTTPS deployment; nosniff/referrer/frame headers are present.
- With `--ai` and `SMOKE_ALLOW_AI=1`, exactly one API request is made and the response has `meta.llmRequested: true` with a complete AI status. Do not run this by default; it may be billable and requires deployment approval.

The script does not print response bodies containing user text and does not write secrets.

## Monitoring and incident response

- Watch health non-200, 5xx rate, p95 latency, 429 rate, URL-fetch failure rate, and LLM error/cost. No analytics or session replay.
- Logs are sanitized structured events: request ID, route, status, duration, coarse code. Never enable request-body logging.
- Roll back immediately if health, analyze, or security headers fail, or if the error rate spikes. There is no data to restore.
- Record incident time, build, symptom, mitigation, and follow-up. SEV1/2 get a blameless post-mortem.
- In-memory rate limits, cache, and AI daily counters reset on restart/deploy. Document this behavior during incident review.

## Budgets

`scripts/check-budgets.mjs` measures route-owned client JS gzip, total static CSS gzip, and largest HTML response gzip from the production build. Shared framework bytes are excluded from the route-owned JS number; raw total client JS is larger and recorded in [docs/TESTING.md](TESTING.md). A budget miss is a release concern; document the measured value and trade-off rather than hiding it.
