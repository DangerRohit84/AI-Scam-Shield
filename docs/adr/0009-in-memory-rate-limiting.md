# ADR-0009: In-memory, per-instance rate limiting

## Context

The API needs basic abuse and cost protection without adding a database, Redis, or account system. Serverless platforms may run multiple instances and reset state on deploy/cold start.

## Decision

Use in-memory token buckets keyed by a salted hash of the client address, with separate analyze and AI-enabled buckets. Return 429 with `Retry-After`. Apply conservative defaults (`RATE_LIMIT_ANALYZE_MAX=20`, `RATE_LIMIT_AI_MAX=5` per 60 seconds), and cap AI daily usage per instance. Do not trust proxy headers unless the platform explicitly documents them; document that limits are best-effort.

## Alternatives considered

- Redis/Upstash shared buckets: more accurate across instances, but adds an external dependency, secret, latency, and failure mode.
- Platform WAF rate limiting: useful as an outer layer, not guaranteed on both Vercel and Render at this tier.
- No limits: unacceptable for URL fetching and optional LLM cost.

## Consequences

- A determined distributed abuser can exceed limits; in-memory limits are not a security boundary on their own.
- Counters reset on restart/deploy and are independent per instance.
- The app must remain safe under burst traffic through body/URL/LLM caps as well.
- If a deployment needs stronger guarantees, add a shared store and a new ADR.

## Revisit trigger

Revisit when the app has meaningful traffic, when LLM cost requires hard global caps, or when the platform exposes reliable client identity and proxy semantics.
