# AI Scam Shield

AI Scam Shield is an educational web app for checking a suspicious message, email, offer, or link and getting a fast, explainable second opinion.

The deterministic risk engine is the source of truth. It is designed to work without a login and without an AI key. An optional server-side LLM may reword the explanation, but it can never change the score, level, signals, or actions. The app is a served web app and is not a PWA or an offline application.

## Status

The v1 product surface is implemented: four input modes, a deterministic analysis engine, evidence and actions, URL safety controls, prevention library, quiz, About/Privacy pages, and an opt-in AI wording layer. Deployment and post-deploy smoke checks are pending explicit release approval. The evidence below is generated from this repository; none of the links point to a live deployment.

## Stack

- Next.js App Router with TypeScript (strict)
- Tailwind CSS with local design tokens
- Zod for boundary validation and typed contracts
- parse5 for in-process HTML extraction
- Vitest, React Testing Library, fast-check, Playwright, and axe
- ESLint with type-aware rules

## Requirements

- Node.js 22.12 or newer
- npm 10 or newer

## Getting started

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. The app runs without any LLM configuration; AI stays disabled until a complete provider configuration is supplied.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint with zero warnings allowed |
| `npm run typecheck` | Run the TypeScript compiler in no-emit mode |
| `npm run check:static` | Run typecheck and lint |
| `npm test` | Run the unit and component test suite once |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run coverage` | Run tests with coverage thresholds enforced |
| `npm run test:e2e` | Run Playwright against a production build |
| `npm run test:a11y` | Run the axe-tagged Playwright checks |
| `npm run smoke -- <base-url>` | Run post-deploy smoke checks (after approval) |
| `npm run verify` | Run static checks, security scans, coverage, build, E2E, and axe |

Playwright needs a Chromium browser:

```bash
npx playwright install chromium
```

## Environment

All environment variables are optional. Missing LLM variables disable AI rather than breaking the deterministic path. Partial or malformed LLM configuration also fails closed. Secrets are server-only and must never be placed in `NEXT_PUBLIC_*` variables, source files, or logs.

See `.env.example` for the documented names and defaults. Server configuration is parsed once at the server boundary in `src/server/env.ts`; no other module should read `process.env`.

## Architecture summary

The browser posts a Zod-validated request to `/api/analyze`. The Node runtime route enforces body, origin, content-type, and rate limits, then calls a deterministic use case. The use case composes pure detectors, scoring, confidence, actions, and templates. URL inputs pass through a policy guard, DNS pinning, redirect revalidation, bounded fetch, and parse5 extraction; failures degrade to lexical evidence. The result contract is validated before returning. If a visitor opted in before submit and a provider is configured, one hash-bound snapshot may produce validated wording; the deterministic fields are copied unchanged. No database, queue, or stored scan exists.

Detailed boundaries and request flow are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Rubric-to-evidence map

The team does not claim a rubric score. The table lists the artifacts an evaluator can inspect. Demo timestamps refer to the script in [docs/DEMO.md](docs/DEMO.md); no video is recorded in this repository, and deployment remains unexecuted until explicit approval.

| Rubric category (weight) | Design choice | Evidence artifact(s) | How measured | Demo timestamp |
| --- | --- | --- | --- | --- |
| Problem Statement Alignment (30%) | Five scam categories, four input modes, evidence, tactics, actions, verification, reporting, prevention center, library, quiz | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DEMO.md](docs/DEMO.md), `src/content/library/entries.ts`, `src/content/quiz/questions.ts`, `tests/golden/corpus.test.ts`, `tests/e2e/analyze.spec.ts` | Curated corpus tests, E2E journeys, and library/quiz component tests | 0:00-0:50 core demo; 2:15-2:35 prevention |
| Code Quality (20%) | Strict TypeScript, schema-first contracts, pure domain core, ports/adapters, typed content, ADRs | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/adr/0001-nextjs-app-router.md](docs/adr/0001-nextjs-app-router.md), `src/domain/schemas/`, CI static gate | `npm run check:static`; dependency-direction review; ADR set | 2:35-2:50 evidence |
| Security (15%) | SSRF guard and pinned fetch, XSS-safe rendering, minimal prompt/one-request AI, headers/CSP, rate limits, no secrets in the client | [SECURITY.md](SECURITY.md), [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md), `tests/security/`, `tests/e2e/security-headers.spec.ts`, `scripts/scan-client-bundle.mjs` | SSRF matrix, XSS/prompt-injection tests, header assertions, bundle scan, sanitized-log tests | 1:35-1:55 AI; 1:55-2:15 URL safety |
| Efficiency (15%) | Deterministic CPU fast path, bounded URL/LLM work, single-request AI, small client surface, route-owned budgets | `scripts/check-budgets.mjs`, `tests/performance/budget-check.test.ts`, build output, [docs/TESTING.md](docs/TESTING.md) | Production build route-owned JS/CSS/response gzip budgets; timeout/fallback tests | 2:35-2:50 evidence |
| Testing (10%) | Unit, component, API, property, security, E2E, axe, coverage thresholds, deterministic fixtures | [docs/TESTING.md](docs/TESTING.md), `.github/workflows/ci.yml`, `coverage/` (generated), `playwright-report/` (generated), `tests/` | `npm run coverage` and `npm run verify`; CI logs; reports generated from this commit | 2:35-2:50 evidence |
| Accessibility (10%) | WCAG 2.2 AA target, native semantics, focus management, axe checks, keyboard flows | [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md), `tests/a11y/`, `tests/e2e/a11y.spec.ts`, About accessibility statement | axe on routes/states; keyboard E2E; manual checklist recorded as pending where not performed | 2:15-2:35 prevention; 2:35-2:50 evidence |

The full design rationale and evaluation map are in [docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md](docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md). The implementation plan is in [docs/superpowers/plans/2026-12-06-ai-scam-shield.md](docs/superpowers/plans/2026-12-06-ai-scam-shield.md).

## Deployment

`vercel.json` and `render.yaml` describe the two supported targets. Neither creates a deployment by itself. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for env names, health checks, headers, rollback, and the approval gate.

## Privacy and safety

- No accounts, database, analytics, cookies, or stored scans.
- Every sample in the product is fictional and uses reserved `.example` domains.
- Results are heuristic signals, not proof, and are never legal or financial advice.
- The copy does not claim offline operation, PWA support, full Hindi/Telugu support, a guaranteed score, or a 100/100 result.
