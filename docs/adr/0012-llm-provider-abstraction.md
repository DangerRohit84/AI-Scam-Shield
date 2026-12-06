# ADR-0012: LLM provider abstraction, opt-in UX, and prompt-injection controls

## Context

AI wording is optional and must never be required for the deterministic result. Provider APIs differ, keys are sensitive, output can be malformed, and user text can contain prompt-injection attempts. The app must also run with no key and must not make a billable call unless the visitor explicitly opts in before submitting.

## Decision

Define a small `LlmPort` with one `enhance(snapshot, signal)` method. Implement Gemini and OpenAI-compatible adapters behind env-configured provider selection. Request only a redacted, immutable deterministic snapshot. Enforce one attempt, timeout, daily cap, snapshot-size cap, and no retries/refetch. Validate strict JSON against the snapshot hash/score/level/known signal IDs, reject links/HTML/emails/certainty/injection-like text, and copy deterministic fields unchanged. A failure returns a fallback note. The UI shows the opt-in only before submit and only when configured.

## Alternatives considered

- Direct provider calls in the route/UI: duplicates policy, leaks config, and risks multiple calls.
- Provider SDKs: larger dependencies and provider-specific behavior; a small fetch adapter is easier to bound and test.
- Post-result "explain again" button: can trigger a second analyze/refetch and violates the one-request invariant.
- Free-form AI text: easier, but unsafe and unverifiable.

## Consequences

- Provider failures are non-fatal and user-visible as a fallback.
- The prompt/output validator is security-critical and must be covered by tests.
- The app remains deterministic and testable without a real provider.
- A new provider needs an adapter, env validation, tests, and review of the same invariant.

## Revisit trigger

Revisit if a provider offers verifiable structured output that removes a validation gap, if a new modality is added, or if the opt-in/single-request model changes.
