# ADR-0010: Typed static content model for library and quiz

## Context

The prevention library needs 12 reviewed case files across five categories, and the quiz needs 8 reviewed questions including a benign control. Content must be fictional, use reserved domains, and cannot drift from the schemas or introduce unsupported claims.

## Decision

Store library entries and quiz questions as typed TypeScript under `src/content`, validated by Zod content schemas. Pages render them through tested components; no CMS, database, or runtime fetch is needed. Report links are a static allowlist in `src/content/report-links.ts`.

## Alternatives considered

- MDX files: good authoring, but weaker type guarantees and easier to introduce arbitrary markup.
- JSON + runtime parsing: typed after validation, but adds a load/validation step and weaker editor feedback.
- CMS: unnecessary operational and trust surface for a fixed v1 set.
- Database content: rejected with the no-storage decision.

## Consequences

- Content errors fail typecheck/tests before deploy.
- Adding an entry requires a code change and review; that is desirable for safety and fiction checks.
- Non-developers cannot edit content without the repository workflow.
- Copy audits and category coverage are testable in CI.

## Revisit trigger

Revisit if non-technical editors need a workflow, content volume grows beyond a small reviewed set, or localized content requires a structured translation workflow.
