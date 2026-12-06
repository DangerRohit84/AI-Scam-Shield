# ADR-0002: Deterministic engine is authoritative; LLM rewrites wording only

## Context

Scam detection must be explainable, reproducible, testable, and usable without a provider key. LLM output is probabilistic, can be prompt-injected, and can contradict evidence. Users still benefit from calmer, simpler wording.

## Decision

The rule engine owns score, level, confidence, signals, tactics, actions, verification steps, report links, and the result hash. AI is a server-side, opt-in, one-attempt adapter that receives an immutable hash-bound snapshot and may return only validated wording. Deterministic fields are copied unchanged. AI failure returns a fallback note; it never blocks the deterministic result.

## Alternatives considered

- LLM-first classification: better free-form language coverage, but non-deterministic, hard to explain, costly, and unsafe without provider access.
- No AI at all: simplest and safest, but loses the optional plain-language benefit expected by the brief.
- LLM that may change the result: rejected because it defeats evidence, testability, and the hash/single-request invariant.

## Consequences

- The app works with no LLM key and degrades gracefully.
- Prompt and output validation are security-critical (`src/server/llm/validate.ts`).
- AI wording is clearly labeled as non-authoritative in the result UI.
- Tests can assert exact deterministic output while separately testing provider behavior with a fake provider.

## Revisit trigger

Revisit if a model is used for anything beyond wording (for example category discovery) or if a provider offers verifiable structured output that materially improves the product without weakening determinism.
