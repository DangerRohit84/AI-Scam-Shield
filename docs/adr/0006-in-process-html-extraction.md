# ADR-0006: In-process HTML extraction with parse5; no subprocess or OCR

## Context

The URL pipeline needs visible text and page metadata without executing scripts. A previous project's coverage gap came from analysis in a subprocess outside instrumentation. OCR/PDF parsing would add binary dependencies, latency, and new privacy risk.

## Decision

Parse bounded HTML in the same Node process with parse5. Skip scripts, styles, templates, and non-visible content; normalize whitespace; cap extracted text and evidence excerpts; derive only bounded page facts (title, form/password hints, brand-like terms, etc.). Do not use a headless browser, subprocess, worker analysis, OCR, or PDF parsing in v1.

## Alternatives considered

- Headless Chromium: renders JS-heavy pages but is heavy, executes untrusted code, and is hard to bound safely.
- Regex-only extraction: cheaper but brittle and prone to script/style leakage.
- External extraction service: adds data sharing, availability, and cost dependencies.
- Subprocess parser: coverage and isolation complexity without a v1 need.

## Consequences

- Every extraction branch is instrumented by the same Vitest run.
- JavaScript-only pages degrade; the result states that page content could not be confirmed.
- Malformed HTML is handled without throwing; extraction is bounded.
- OCR/PDF inputs are explicitly out of scope.

## Revisit trigger

Revisit if a future requirement needs rendered page content or document ingestion; that requires a new threat model, sandbox decision, and coverage strategy.
