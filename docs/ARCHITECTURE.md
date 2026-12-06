# Architecture

## Context

AI Scam Shield is one deployable Next.js application. It gives an educational second opinion on text, email content, offers, and URLs. The deterministic engine is authoritative; an optional LLM only rewrites wording. There is no account system, database, queue, object storage, or cron job.

```mermaid
flowchart LR
  visitor[Visitor browser] -->|same-origin JSON| web[Next.js app]
  web --> analyze[POST /api/analyze]
  web --> health[GET /api/health]
  analyze --> guard[Request guard and rate limit]
  guard --> usecase[Analyze use case]
  usecase --> domain[Pure domain engine]
  usecase -->|URL input only| url[Safe URL pipeline]
  url -->|bounded page facts| domain
  usecase -->|opt-in, hash-bound snapshot| llm[LLM port]
  llm -->|validated wording only| result[Result reconciliation]
  domain --> result
  result -->|Zod-validated JSON| web
```

## Runtime choices

- Next.js App Router with React Server Components for page shells. Client components are limited to interactive surfaces: the analyze form, result rendering, library search, quiz, and checklist.
- Node.js runtime for `/api/analyze` and `/api/health` because the URL pipeline needs DNS resolution, pinned sockets, streaming byte limits, and redirect revalidation. No edge runtime for analysis.
- A nonce-based Content Security Policy is set in `middleware.ts`. Pages that render the app shell are dynamically rendered (`export const dynamic = "force-dynamic"`) so the nonce reaches script tags. This trades HTML cacheability for strict script policy; see [ADR-0008](adr/0008-nonce-csp-dynamic-rendering.md).
- The baseline security headers are set in `next.config.ts`; middleware adds only the per-request CSP and nonce. HSTS is emitted in production.
- In-memory caches and rate buckets are per process. They are not durable coordination primitives; see [ADR-0009](adr/0009-in-memory-rate-limiting.md).
- Static content is typed TypeScript in `src/content`; see [ADR-0010](adr/0010-typed-static-content.md).

## Module boundaries

| Area | Path | Responsibility | May depend on |
| --- | --- | --- | --- |
| Domain contracts | `src/domain/schemas` | Zod request/result/content contracts, inferred types | `src/domain` constants/result only |
| Pure domain | `src/domain/analysis`, `src/domain/parsing` | Detectors, scoring, confidence, actions, templates, canonical hash input | Domain contracts, lexicons |
| URL policy | `src/server/url` | IP guard, DNS port, pinned fetch, redirects, extraction, page signals, cache | Domain contracts, Node APIs, parse5 |
| Use case | `src/server/use-cases` | Orchestrates deterministic analysis, URL facts, optional AI, result validation | Domain, URL ports, LLM port |
| LLM adapter | `src/server/llm` | One-attempt provider request, prompt building, output validation/reconciliation | Env config, domain result |
| Security | `src/server/security`, `middleware.ts` | Request guard, rate limits, CSP/header construction | Env, domain errors |
| Interface | `src/app`, `src/components` | Route handlers, UI, focus behavior, error presentation | Use case/contracts via server boundary |
| Content | `src/content` | Reviewed library, quiz, copy, lexicons, allowlisted report links | Types only |

Dependency direction is inward: UI and route adapters depend on use cases and contracts; domain code does not import server adapters, React, Next.js, or Node built-ins.

## Request flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Route
  participant G as Guard/limits
  participant U as Use case
  participant D as Deterministic engine
  participant F as URL pipeline
  participant L as LLM port
  B->>R: POST /api/analyze (Zod body)
  R->>G: method, origin, type, size, rate
  G-->>R: accepted or typed error
  R->>U: analyze(valid request)
  U->>D: analyze text, URLs, page facts
  D-->>U: canonical assessment + hash
  opt URL input and allowed
    U->>F: fetch with DNS pin and redirect checks
    F-->>U: bounded page facts or degraded reason
    U->>D: recompute once with page facts
  end
  opt AI requested before submit and configured
    U->>L: one enhance(snapshot, signal)
    L-->>U: validated wording or failure
    U->>U: copy deterministic fields, attach AI status
  end
  U-->>R: Zod-validated AnalysisResult
  R-->>B: 200 JSON, Cache-Control: no-store
```

1. `middleware.ts` generates a 128-bit nonce and sets request/response CSP headers.
2. `/api/analyze` rejects wrong method/origin/content type, reads a bounded body before JSON parsing, and applies an analyze bucket plus a separate AI bucket when `aiExplanation` is true. It returns typed error envelopes with `requestId`, `code`, `message`, `fieldErrors`, and `retryAfterMs` where relevant.
3. The use case builds input metadata, runs lexical URL signaling, and optionally fetches allowed URL inputs. Failures become explicit `urlFetch` states (`not_requested`, `ok`, `failed`, `blocked`) rather than exceptions.
4. The deterministic engine merges signals, caps families, calibrates scores, derives confidence/actions/verification/report links, and validates the result contract.
5. If opted in and configured, the LLM port receives one immutable snapshot, one attempt, a timeout, and a daily/snapshot cap. Output must echo the snapshot hash, score, and level, reference known signal IDs, and contain no links, HTML, certainty claims, or injection-like instructions. Deterministic fields are never replaced.
6. The route logs sanitized metadata only and returns the result with `no-store`.

## Error model

- Domain and use cases use a small `Result<T, E>` union. Expected failures are values, not thrown exceptions.
- Boundary schemas validate requests and results. Unknown keys are rejected. Client-facing error messages are stable and do not echo input.
- HTTP mapping is centralized: validation 400/422, oversized body 413, unsupported media 415, origin 403, rate limit 429 with `Retry-After`, unexpected 500 with a request ID.
- UI states cover idle, validating, submitting, success, recoverable error, rate-limit error, blocked URL, degraded URL, and AI used/fallback/disabled.

## Determinism and privacy

- No wall-clock value, randomness, locale-dependent comparison, or network result influences the score. URL page facts are bounded and passed as input; unavailable facts lower confidence rather than inventing signals.
- Result hashing normalizes order and excludes input metadata and AI wording. The optional AI snapshot includes only redacted assessment facts and evidence quotes.
- No cookies, analytics, localStorage, session storage, IndexedDB, or service worker. Logs use an allowlist/redaction path and never receive raw message text, full URL, email, IP, prompt, or completion.

## Performance

- Deterministic analysis is CPU-only and bounded by `MAX_TEXT_CHARS`, `MAX_URL_CHARS`, extracted URL count, and signal caps.
- URL work has one total timeout, a response byte cap, a redirect cap, and a short page cache keyed by a salted digest.
- AI is opt-in, one attempt, bounded by timeout and snapshot size, and never retried.
- `scripts/check-budgets.mjs` measures the largest route-owned client JS gzip, total static CSS gzip, and largest HTML response gzip. Shared React/Next framework bytes are excluded from the JS number because they are not route-owned; raw total client JS is larger and documented in [docs/TESTING.md](TESTING.md). The budget is a regression signal, not a runtime guarantee.
- Nonce CSP requires dynamic HTML. The cost is reduced HTML/CDN caching; static assets remain immutably cached. This is the accepted trade-off in ADR-0008.

## Deployment shape

The same build runs on Vercel (primary) or Render (fallback). Platform-specific files only declare build/start/health settings. No deployment URL is hardcoded. Set `SITE_URL` after a deployment exists. Rollback is a stateless redeploy of a previous build. See [docs/DEPLOYMENT.md](DEPLOYMENT.md).
