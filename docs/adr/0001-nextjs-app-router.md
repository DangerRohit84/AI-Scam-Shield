# ADR-0001: One Next.js App Router and TypeScript codebase

## Context

The product needs a public educational UI, two server endpoints, a deterministic analysis engine shared by tests and runtime, and a small optional server-side AI adapter. The team is small and the v1 scope excludes accounts, background jobs, and independent services.

## Decision

Use one Next.js App Router application with strict TypeScript for the UI, route handlers, domain engine, and server adapters. Client components are limited to interactive surfaces. `/api/analyze` and `/api/health` use the Node.js runtime. Domain code remains framework-free and imports no React, Next.js, or Node built-ins.

## Alternatives considered

- Separate React SPA and Node API service: more deployables, CORS/auth surface, shared-type duplication, and no v1 benefit.
- A pure static site with browser analysis: would expose all logic, make URL fetching unsafe/impossible, and prevent server-side rate limits and optional AI.
- A server-rendered framework other than Next.js: viable, but the team already uses the App Router and it provides routing, metadata, middleware, and a simple Vercel/Render story.

## Consequences

- One build, one start command, one env contract, and one test runner setup.
- Next.js conventions (server/client boundary, route handlers, middleware) must be respected. Domain tests run in Node, not a browser.
- The App Router's static rendering interacts with nonce CSP; see ADR-0008.
- Platform lock-in is limited to deployment configuration, not domain code.

## Revisit trigger

Revisit when adding a second client (for example native mobile), independent scaling needs for URL fetching, or a background job/queue that cannot fit the request lifecycle.
