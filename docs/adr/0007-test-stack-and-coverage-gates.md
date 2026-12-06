# ADR-0007: Vitest + RTL + Playwright + axe with enforced coverage gates

## Context

The product needs fast unit feedback, component behavior tests, production-build E2E, accessibility checks, and deterministic security regressions. Coverage must be trustworthy and not hide logic in subprocesses.

## Decision

Use Vitest (Node and jsdom), React Testing Library, user-event, fast-check, Vitest V8 coverage, Playwright, and axe. Enforce global 90% lines/statements/functions/branches and 95% branches for `src/domain/**` and `src/server/url/**`. Run E2E against `next build && next start` with retries 0 and no external network. Use a local fake provider for AI E2E. Generate text, lcov, html, and json-summary reports. Keep exclusions to type-only declarations.

## Alternatives considered

- Jest: viable, but Vitest shares the Vite transform and is faster for this stack.
- Cypress: good E2E, but Playwright's request routing and multiple contexts suit the fake-provider and header checks better.
- No coverage thresholds: encourages box-ticking and allows the prior parser gap to recur.
- Subprocess/worker analysis: would require coverage propagation; rejected with OCR out of scope.

## Consequences

- Branch coverage requires edge-case fixtures, not just happy paths.
- Critical thresholds are stricter than global; a miss fails CI.
- Playwright builds the app, so E2E is slower than unit tests but verifies the production path.
- Tests must not depend on real DNS, time, or provider availability.

## Revisit trigger

Revisit if the E2E run becomes a CI bottleneck that cannot be split safely, or if a new runtime boundary cannot be instrumented by the same process.
