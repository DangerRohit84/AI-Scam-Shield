# AI Scam Shield

AI Scam Shield is an educational web app for checking a suspicious message, email, offer, or link and getting a fast, explainable second opinion.

The deterministic risk engine is the source of truth. It is designed to work without a login and without an AI key. An optional server-side LLM may reword the explanation, but it can never change the score, level, signals, or actions. The app is a served web app and is not a PWA or an offline application.

## Status

This repository is at the Task 1 scaffold stage. It currently contains the project tooling, CI, a typed server-environment parser, and an accessible placeholder shell. The analyzer, prevention content, and API routes are implemented in later tasks.

## Stack

- Next.js App Router with TypeScript (strict)
- Tailwind CSS
- Zod for boundary validation
- Vitest, React Testing Library, and fast-check for unit and property tests
- Playwright and axe for end-to-end and accessibility checks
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
| `npm run verify` | Run static checks, coverage, build, E2E, and axe |

Playwright needs a Chromium browser:

```bash
npx playwright install chromium
```

## Environment

All environment variables are optional. Missing LLM variables disable AI rather than breaking the deterministic path. Partial or malformed LLM configuration also fails closed. Secrets are server-only and must never be placed in `NEXT_PUBLIC_*` variables, source files, or logs.

See `.env.example` for the documented names and defaults. Server configuration is parsed once at the server boundary in `src/server/env.ts`; no other module should read `process.env`.

## Project documentation

- Design specification: [docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md](docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md)
- Implementation plan: [docs/superpowers/plans/2026-12-06-ai-scam-shield.md](docs/superpowers/plans/2026-12-06-ai-scam-shield.md)

## Privacy and safety

- No accounts, database, analytics, cookies, or stored scans.
- Every sample in the product is fictional and uses reserved `.example` domains.
- Results are heuristic signals, not proof, and are never legal or financial advice.
