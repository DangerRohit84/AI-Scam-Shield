# ADR-0003: Stateless, no accounts, database, or stored scans

## Context

Submitted messages can contain personal or sensitive content. The product is an educational second opinion, not a case-management or monitoring system. A hackathon deployment has no operations team for backups, retention, or access control.

## Decision

Do not add accounts, a database, a queue, object storage, or scan history. Analyze in memory per request and return the result. Keep only bounded in-memory URL page-fact cache and rate counters, both per process and short-lived. Do not use cookies, analytics, localStorage, sessionStorage, IndexedDB, or a service worker.

## Alternatives considered

- Account-based history: useful for repeat use, but adds auth, PII, retention, deletion, and breach scope.
- Anonymous saved scans: still stores sensitive content and needs privacy controls.
- Server database for rate limits/cache: more reliable across instances, but adds an external dependency and secrets without being required for v1.

## Consequences

- Refreshing or leaving the page loses the result. This is intentional and stated in the UI.
- Rate limits and caches reset on restart/deploy and are not shared across instances.
- Rollback is a stateless redeploy; there is no data migration.
- Any future storage requires a new threat model, retention policy, and ADR.

## Revisit trigger

Revisit when adding accounts, saved history, a shared rate-limit store, or any feature that requires correlation across requests.
