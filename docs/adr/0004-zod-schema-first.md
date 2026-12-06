# ADR-0004: Zod schema-first contracts with strict TypeScript

## Context

The browser, API route, use case, URL pipeline, AI adapter, and tests exchange structured data. Hand-written interfaces drift from runtime validation, especially at the untrusted request boundary and when provider output is malformed. The project also bans `any` to keep unsafe assumptions visible.

## Decision

Define request, result, content, and error contracts in Zod under `src/domain/schemas`. Infer TypeScript types from schemas. Validate at every trust boundary: request parsing, result validation, content loading, and AI output. Use strict TypeScript, no `any`, and typed `Result<T, E>` values for expected failures.

## Alternatives considered

- TypeScript interfaces with manual checks: less runtime safety and duplicated logic.
- A validation library with heavier runtime/codegen: unnecessary for this schema size.
- No validation, trust the client: unacceptable for an API and for provider output.

## Consequences

- One source of truth for field names, caps, and error shaping.
- Unknown keys are rejected, which catches drift early.
- Schema changes can break fixtures and tests; that is deliberate.
- Zod adds a small bundle/runtime cost; the server validates even when the client also validates.

## Revisit trigger

Revisit if schema compilation becomes a measured performance problem, or if a standard schema format is required for a second consumer.
