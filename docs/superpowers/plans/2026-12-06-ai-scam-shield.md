# AI Scam Shield Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a deployable, privacy-first AI Scam Shield that detects, explains, and prevents digital scams with a deterministic engine, optional single-request AI wording, safe URL inspection, accessible prevention content, and submission-ready evidence.

**Architecture:** One Next.js App Router + TypeScript modular monolith. A pure `src/domain` engine owns detection, scoring, calibration, confidence, actions, and deterministic result assembly; `src/server` owns URL/DNS, LLM, rate-limit, logging, and composition; `src/components` and `src/app` provide a semantic, accessible UI. The deterministic path is authoritative and works without login or LLM keys. AI is a pre-submit, same-request wording layer over an immutable deterministic snapshot. File ownership follows spec §6.4; every task below names its files and interfaces.

**Tech Stack:** Next.js App Router, React, strict TypeScript, Zod, Tailwind CSS with custom tokens, `parse5`, `tldts` if used, Vitest + React Testing Library + user-event, Playwright, `@axe-core/playwright`, `vitest-axe`, fast-check, Node.js LTS, Vercel primary / Render fallback.

**Spec:** `docs/superpowers/specs/2026-12-06-ai-scam-shield-design.md`

## Global Constraints

- **Plan only:** do not scaffold, install packages, create product code, deploy, or run `git init` while producing this plan. Execution starts only after human approval.
- **One codebase:** Next.js App Router, Node runtime (`export const runtime = "nodejs"`) for `/api/analyze` and `/api/health`; Vercel primary and Render fallback; no Vercel-only primitives.
- **No persistence:** no database, accounts, login, cookies, localStorage, sessionStorage, IndexedDB, analytics, session replay, server-side scan history, or disk cache.
- **Dependency limits:** no component library, icon package, web fonts, global state manager, React Query, third-party browser scripts, or CDN assets. Inline SVG only.
- **Contracts:** Zod `.strict()` schemas are the source of truth for request, result, error, env, content, and LLM output; TypeScript types derive via `z.infer`; unknown keys rejected; no duplicate boundary types.
- **Type safety:** strict TypeScript with the flags in spec §6.7; no `any`; type-aware ESLint with `--max-warnings=0`; `react/no-danger` error; enforced dependency boundaries.
- **Input limits:** text 1–20,000 characters; URL 1–2,048; request body 64 KiB (65,536 bytes; still bounded; enforce before JSON parsing); max 5 extracted URLs; max 12 displayed signals; max 3 evidence items per signal; quotes ≤160 characters; response ≤64 KiB.
- **URL security:** only `http:`/`https:`; only ports 80/443; no embedded credentials; no IP-literal fetch; reject private, loopback, link-local, metadata, multicast, reserved, and special-use destinations; validate every DNS answer, pin one address, revalidate every redirect, max 3 redirects, block HTTPS→HTTP downgrade, 2.5 s connect / 4 s total, 750 KB cap, no cookies/JS, content types limited to HTML/XHTML/plain text.
- **AI boundaries:** AI is opt-in through a pre-submit toggle and travels in the same `POST /api/analyze`; deterministic analysis runs once; the server computes `meta.deterministicResultHash` before AI; the LLM receives only the immutable assessment snapshot; no second analyze request, recomputation, refetch, retry, or post-result AI button; failure/timeout/over-cap/invalid output returns the deterministic result with `aiExplanation.status = "fallback"`.
- **AI limits:** `LLM_MAX_SNAPSHOT_CHARS=12000`; never truncate the snapshot; one attempt; timeout ≤3.5 s; temperature ≤0.2; max output tokens ~300; provider output strict-JSON + Zod validated; reject URLs, unknown signal IDs, score/level contradictions, HTML/control characters, and hash mismatch.
- **Privacy:** no raw message, URL, hostname, email, phone, IP, prompt, completion, or page text in logs; logs contain only request ID, method, route, status, duration, error code, signal count, fetch status category, and AI used/fallback; URL cache is in-memory, ≤100 entries, ≤60 s TTL, salted-hash keyed, derived page facts and bounded excerpts only, no raw URL/HTML/full page text; API `Cache-Control: no-store`.
- **Accessibility:** WCAG 2.2 AA target; axe 0 violations on every route/state; keyboard-only completion; visible focus; focus management; native semantics; no color-only risk; 200% text / 400% zoom / 320 px reflow; forced-colors; reduced motion; ≥24×24 px targets.
- **Language and copy:** English-first UI and primary content; a small reviewed Hinglish/transliterated phrase set; no full Hindi/Telugu/translation/parity claim. Low risk is never called “safe.” Never claim offline/PWA operation; say “no login and no AI key required” or “no external AI call.”
- **Content:** ≥12 library entries across all five scam categories; ≥8 quiz questions including a benign control; fiction only; reserved `.example` domains; no live phishing URLs, real PII, logos, or invented metrics.
- **Testing:** Vitest, React Testing Library, Playwright, axe, and fast-check; global coverage ≥90% lines/statements/functions/branches; `src/domain/**` and `src/server/url/**` branches ≥95%; no external network or wall-clock dependence in CI; no subprocess coverage gaps; retries 0; no arbitrary sleeps.
- **Deployment:** never deploy without explicit user approval; production build must succeed with no `LLM_*` variables; health endpoint and security headers verified; rollback is a stateless redeploy.

## Review Focus

These are the five input classes/failure modes most likely to bite a real user; each is pinned to a named test in the owning task.

1. **Prompt injection inside pasted text, page excerpts, or evidence quotes.** Deterministic score, level, signals, actions, and links must not change; AI may only reword the immutable snapshot, and invalid output must fall back. Pinned by Task 9 `promptInjectionCannotChangeAuthoritativeResultOrAddLinks` and Task 16 `ai-single-request.spec.ts`.
2. **SSRF through redirects, DNS rebinding, encoded addresses, or userinfo tricks.** No outbound request may reach a private/reserved/metadata destination; every redirect hop is revalidated and only the pinned address is used. Pinned by Task 7 `ssrfMatrixBlocksWithoutNetwork`, `dnsRebindingUsesOnlyPinnedAddress`, and `redirectsRevalidateEveryHop`.
3. **XSS or misleading rendering from evidence, page titles, URLs, and AI text.** Everything untrusted renders as text; user URLs are never anchors; no `dangerouslySetInnerHTML`; control/bidi characters stripped. Pinned by Task 13 `untrustedTextRendersAsTextAndUserUrlsNeverBecomeLinks` and Task 15 `xssPayloadsRemainTextAndCspBlocksInlineScript`.
4. **Oversized, ambiguous, or Unicode-obfuscated input.** Server and client caps hold; offsets remain valid; zero-width/homoglyph input is detected rather than silently normalized; Hinglish is limited and evidence-bearing. Pinned by Task 3 `unicodeAndOversizedInputPreserveOffsets`, Task 6 `propertyInvariantsHoldForBoundedInputs`, and Task 10 `rejectsOversizedAndMalformedPayloadsWithSafeErrors`.
5. **URL fetch failure, block, or degradation.** The result remains valid and useful, lexical signals remain, `urlFetch.status` is accurate, and the UI does not imply “safe” or show raw upstream errors. Pinned by Task 7 `timeoutDnsTlsAndContentTypeFailuresDegradeSafely`, Task 10 `blockedAndFailedUrlsReturnValidDegradedResults`, and Task 13 `degradedUrlResultExplainsUncertaintyWithoutCallingItSafe`.

---

### Task 1: Project scaffold, tooling, CI, and environment

**Files:**
- Create: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `tailwind.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `lighthouserc.json`
- Create: `.gitignore`, `.env.example`, `.github/workflows/ci.yml`, `README.md`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/server/env.ts`
- Create: `tests/setup/vitest.setup.ts`, `tests/server/env.test.ts`
- Initialize: git repository in the project root with `git init -b main`; preserve `docs/superpowers/**`.

**Interfaces:**
- Consumes: none.
- Produces: `parseServerEnv(raw: NodeJS.ProcessEnv): ServerEnv`.
- Produces: `ServerEnv = { siteUrl: string | null; llm: LlmConfig | null; limits: { maxBodyBytes: number; maxTextChars: number; maxUrlChars: number }; rateLimit: { windowMs: number; analyzeMax: number; aiMax: number }; urlFetch: { timeoutMs: number; maxBytes: number; maxRedirects: number; cacheTtlMs: number }; logLevel: "debug" | "info" | "warn" | "error" }`.
- Produces: `LlmConfig = { provider: "gemini" | "openai-compatible"; apiKey: string; model: string; baseUrl?: string; timeoutMs: number; dailyLimit: number; maxSnapshotChars: number }`.
- Produces: `ConfigurationError` with a safe public message and no environment values.
- Produces: npm scripts `dev`, `build`, `start`, `lint`, `typecheck`, `check:static`, `test`, `test:watch`, `coverage`, `test:e2e`, `test:a11y`, `verify`; `verify` runs static checks, coverage, build, E2E, and axe.

- [ ] **Step 1: Initialize the repository on `main`**

Run: `git init -b main`
Expected: repository initialized on branch `main`; no existing file is removed.

Run: `git status --short`
Expected: existing `docs/` files are untracked and still present.

- [ ] **Step 2: Scaffold without destroying `docs/`**

The root is non-empty because `docs/superpowers/**` already exists, so do not run `create-next-app` directly in the root. Scaffold into a temporary sibling directory such as `../ai-scam-shield-scaffold`, then copy/move the generated app/config files into the root while preserving `docs/`; do not delete or replace `docs/`. Alternatively, initialize `package.json` and the configs manually. Do not copy the sibling `.git`, `node_modules`, or generated reports.

Create the Next.js App Router project with TypeScript, Tailwind, ESLint, `src/`, and the `@/*` alias; add Zod, `parse5`, `tldts` if registrable-domain parsing needs it, and the test/quality dependencies in Global Constraints. Pin exact versions in `package-lock.json` and record the versions in ADR-001 later. Configure Vitest Node environment with `tests/setup/vitest.setup.ts`, Playwright with a production `webServer`, coverage thresholds, and the npm scripts above. Add a placeholder accessible shell to `src/app/layout.tsx` and `src/app/page.tsx`; it is replaced by Task 11. Do not create feature behavior.

Create `.gitignore` with `node_modules/`, `.next/`, `coverage/`, `playwright-report/`, `test-results/`, `.env*`, and generated artifacts such as `.vercel/`, `.lighthouseci/`, `*.tsbuildinfo`, and log files. Add `!.env.example` so `.env.example` stays tracked. Remove the temporary sibling only after verifying the root files and `docs/` are intact.

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Write the failing environment test**

Create `tests/server/env.test.ts` with these cases:
- `emptyEnvDisablesLlmAndUsesDocumentedDefaults` — asserts `env.llm === null`, `env.limits.maxBodyBytes === 65536`, `maxTextChars === 20000`, `maxUrlChars === 2048`, `env.rateLimit.windowMs === 60000`, `analyzeMax === 20`, `aiMax === 5`, `env.urlFetch.timeoutMs === 4000`, `maxBytes === 786432`, `maxRedirects === 3`, `cacheTtlMs === 60000`, and `logLevel === "info"`.
- `partialLlmConfigFailsClosedWithoutLeakingValues` — passes only `LLM_PROVIDER` and asserts `env.llm === null`; serializing the result must not contain the supplied value or any key-like string.
- `completeLlmConfigReturnsAdapterSettings` — passes provider, key, model, timeout, daily limit, and snapshot cap; asserts provider/model/timeout 3500/dailyLimit 200/maxSnapshotChars 12000.
- `invalidBodyLimitThrowsSafeConfigurationError` — passes `MAX_BODY_BYTES=0`; asserts `ConfigurationError` and a message that names the variable without echoing its value.

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm run test -- tests/server/env.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/env'` or `parseServerEnv is not a function`.

- [ ] **Step 5: Implement `parseServerEnv`**

Implement the Zod-validated server environment parser in `src/server/env.ts` for every variable in spec §13.2. Use the documented defaults verbatim. No `LLM_*` configuration means `llm: null`; partial or malformed LLM configuration also means `llm: null` (fail closed) without logging values. Invalid required numeric limits throw `ConfigurationError`. Import `server-only`; test setup may mock it for Vitest. Do not read `process.env` anywhere else.

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run test -- tests/server/env.test.ts`
Expected: PASS with 4 tests.

- [ ] **Step 7: Verify static quality**

Run: `npm run check:static`
Expected: PASS with no type errors and no lint warnings.

- [ ] **Step 8: Create the initial commit**

Run: `git add .`
Run: `git commit -m "chore: scaffold AI Scam Shield with typed environment"`
Expected: one initial commit containing the scaffold, configs, CI workflow, `.gitignore`, `.env.example`, environment parser, tests, and existing `docs/`; `git status --short` is clean except ignored artifacts.

### Task 2: Zod contracts, result types, errors, and content schemas

**Files:**
- Create: `src/domain/result.ts`, `src/domain/constants.ts`, `src/domain/schemas/request.ts`, `src/domain/schemas/result.ts`, `src/domain/schemas/error.ts`, `src/domain/schemas/content.ts`, `src/domain/schemas/index.ts`
- Create: `tests/unit/contracts.test.ts`
- Modify: `src/server/env.ts` only to import shared enum/limit constants if needed; keep env parsing there.

**Interfaces:**
- Consumes: none beyond Zod.
- Produces: `Result<T, E> = { ok: true; value: T } | { ok: false; error: E }`.
- Produces: `AnalyzeRequest`, `AnalysisResult`, `ApiError`, `LibraryEntry`, `QuizQuestion`, `RiskLevel`, `ConfidenceLevel`, `InputKind`, `ScamType`, `SignalFamily`, `Evidence`, `Signal`, `Tactic`, `Action`, `VerificationStep`, `ReportLink`, `UrlFetchMeta`, `AiExplanation`, `AnalysisError`.
- Produces: `FieldErrors = Record<string, string[]>`.
- Produces: `parseAnalyzeRequest(value: unknown): Result<AnalyzeRequest, FieldErrors>` and `parseAnalysisResult(value: unknown): Result<AnalysisResult, string[]>`.
- Produces: `SCHEMA_VERSION = "1"`, `ENGINE_VERSION = "1.0.0"`; bump `ENGINE_VERSION` whenever lexicons, weights, calibration, or scoring templates change.
- Spec note: §7.8 mentions a `scoringVersion` that §5.2 does not define. This plan follows the approved result contract and treats `engineVersion` as the single version for v1; do not add `scoringVersion` without design-owner approval.

- [ ] **Step 1: Write the failing contract tests**

Create `tests/unit/contracts.test.ts` with these cases:
- `acceptsValidTextRequestAndRejectsUnknownKeys` — valid `{ kind: "text", channel: "message", text: "hello", aiExplanation: false }` passes; adding `result: "safe"` fails.
- `rejectsOutOfRangeTextAndUrlLengths` — empty and 20,001-character text fail; empty and 2,049-character URL fail; valid boundary values pass.
- `validatesEvidenceUnionAndResultBounds` — accepts one `text_span` and one `url_part`; rejects `start >= end`, `quote` over 160, a 13th signal, zero evidence, and a tactic with no signal IDs.
- `validatesAiExplanationHashAndFallbackShape` — `basedOnResultHash` must be exactly 64 hex characters; `used` requires text; `fallback` requires a note.
- `rejectsUnsafeErrorDetails` — an `ApiError` with a stack trace or nested upstream body fails schema validation.
- `contentSchemasRejectHtmlAndLiveExampleUrls` — a library entry with an HTML tag or a non-`.example` example URL fails; a valid entry passes.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/contracts.test.ts`
Expected: FAIL with `Cannot find module '../../src/domain/schemas/request'`.

- [ ] **Step 3: Implement the strict schemas and inferred types**

Implement the exact contract in spec §5.2–§5.6 with `.strict()` objects, array/string caps, discriminated unions, and exported inferred types. Keep constants in `src/domain/constants.ts`. Content schemas must reject HTML, require unique IDs at collection validation, and allow only `.example` domains for examples. No implementation logic beyond schema definitions and `safeParse` wrappers.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/contracts.test.ts`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add strict request, result, error, and content contracts`.

### Task 3: Text spans, email headers, and URL extraction

**Files:**
- Create: `src/domain/parsing/text.ts`, `src/domain/parsing/email.ts`, `src/domain/parsing/url.ts`
- Create: `tests/unit/parsing/text.test.ts`, `tests/unit/parsing/email.test.ts`, `tests/unit/parsing/url.test.ts`

**Interfaces:**
- Consumes: `Result`, `AnalyzeRequest`, and contract types from Task 2.
- Produces: `TextSpan = { start: number; end: number; quote: string }`.
- Produces: `findTextSpans(text: string, phrases: readonly string[]): TextSpan[]` using the documented trimming rule and original-string offsets.
- Produces: `EmailHeaders = { from: EmailAddress | null; replyTo: EmailAddress | null; returnPath: EmailAddress | null; subject: { value: string; start: number; end: number } | null; body: string; warnings: string[] }`.
- Produces: `EmailAddress = { displayName: string | null; address: string; start: number; end: number }`.
- Produces: `parseEmailInput(text: string): EmailHeaders`.
- Produces: `ExtractedUrl = { raw: string; start: number; end: number; parsed: URL }` and `extractUrls(text: string, max = 5): ExtractedUrl[]`.
- Produces: `ParsedUrlInput = { raw: string; parsed: URL; hostname: string; registrableDomain: string | null; scheme: "http:" | "https:"; port: number | null; hasCredentials: boolean }`.
- Produces: `parseUrlInput(raw: string): Result<ParsedUrlInput, "invalid_url" | "unsupported_scheme" | "too_long">`; credentials and non-default ports are retained as lexical signals and fetch guards reject them later.

- [ ] **Step 1: Write the failing parser tests**

Create the three test files with these cases:
- `textSpanOffsetsUseOriginalInputAndPreserveZeroWidthCharacters` — a phrase containing a zero-width character still resolves to the exact original substring and `text.slice(start, end) === quote`; trimming follows the documented rule.
- `unicodeAndOversizedInputPreserveOffsets` — a 20,000-character mixed-script input and a 2,048-character URL do not throw or hang; every reported span resolves; 20,001-character text and 2,049-character URL return the typed limit error.
- `emailParserHandlesDisplayNameReplyToAndMalformedHeadersWithoutThrowing` — parses `From`, `Reply-To`, `Return-Path`, and `Subject` with offsets; a body-only input returns null headers and no fabricated evidence; malformed/oversized header text returns warnings.
- `urlExtractorCapsAtFiveAndPreservesOffsets` — extracts five URLs in order and ignores the sixth; each `raw` equals `text.slice(start, end)`.
- `urlParserRejectsNonHttpSchemesButRetainsCredentialAndPortForms` — rejects `javascript:`, `data:`, and `file:`; accepts `http(s)`, keeps `user:pass@host` with `hasCredentials: true`, and keeps port 8080 for lexical signaling; fetch blocking is Task 7.
- `urlParserNormalizesHostForChecksButPreservesOriginal` — IDNA/lowercase checks do not change the displayed original or offsets; overlong host/URL returns the typed error.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/parsing`
Expected: FAIL with `Cannot find module '../../src/domain/parsing/email'`.

- [ ] **Step 3: Implement the parsers**

Implement bounded, non-destructive parsing. Match on helper copies but always map evidence back to the original string. Email parsing is best-effort and must not claim SPF/DKIM/DMARC validation. URL extraction is lexical only and never fetches. Use `tldts` only for registrable-domain derivation; keep all functions pure and free of Node I/O.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/parsing`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add offset-safe text, email, and URL parsing`.

### Task 4: Deterministic detectors and reviewed lexicons

**Files:**
- Create: `src/domain/analysis/types.ts`, `src/domain/analysis/signal-defs.ts`, `src/domain/analysis/detectors/index.ts`, `url-domain.ts`, `credential.ts`, `urgency.ts`, `financial.ts`, `impersonation.ts`, `manipulation.ts`, `language.ts`, `offer.ts`
- Create: `src/content/lexicons/en.ts`, `src/content/lexicons/hinglish.ts`, `src/content/brands.ts`
- Create: `tests/unit/detectors/*.test.ts`, `tests/fixtures/text/*.json`
- Create: `tests/fixtures/language/hinglish.json`

**Interfaces:**
- Consumes: `Signal`, `SignalFamily`, `Evidence`, `InputKind` from Task 2; parsers from Task 3.
- Produces: `PageContext = { finalUrl: string; title: string | null; text: string; formCounts: { password: number; email: number; hidden: number }; warnings: string[] }`.
- Produces: `DetectionContext = { inputKind: InputKind; source: "input" | "page"; text: string; urls: readonly ExtractedUrl[]; email: EmailHeaders | null; page: PageContext | null }`.
- Produces: `Detector = (context: DetectionContext) => Signal[]`.
- Produces: `detectAll(context: DetectionContext): Signal[]`; every `text_span` evidence item uses `context.source`.
- Produces: stable signal IDs and severity/points in `signal-defs.ts`; lexicons remain data, not executable code.

- [ ] **Step 1: Write the failing detector tests**

Create one test file per family plus the language fixture test. Cover:
- `eachFamilyFiresWithEvidenceAndStableId` — at least one positive per family; every emitted signal has a stable ID, family, severity 1–5, explanation, and ≥1 evidence item with exact offsets.
- `detectorWithoutEvidenceSuppressesSignal` — a disabled/empty matcher cannot emit a signal.
- `hinglishFixturesFireCredentialSignalWithoutLanguagePenalty` — `OTP bhej do`, `account block ho jayega`, and `KYC update karo` produce a credential/urgency signal with evidence; no language-penalty signal is emitted.
- `zeroWidthAndHomoglyphCharactersAreDetectedNotStripped` — obfuscated text emits `lang.zero_width_or_homoglyph`; the original text remains unchanged.
- `negativeFixturesDoNotEmitFabricatedSignals` — benign appointment, receipt, newsletter, and legitimate OTP-notification fixtures do not emit credential/urgency signals.
- `familyCapsAreNotAppliedInDetectors` — detectors return raw candidates; caps and deduplication are Task 5 concerns.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/detectors tests/fixtures/language`
Expected: FAIL with `Cannot find module '../../src/domain/analysis/detectors'`.

- [ ] **Step 3: Implement detectors and lexicons**

Implement the families and representative signals in spec §7.2. Keep lexicons small, typed, reviewed, and versioned. Hinglish phrases are low-weight evidence-bearing text signals, never a language or grammar penalty. No detector emits a signal without evidence. No outbound calls, randomness, locale-dependent sorting, or time. Use linear scans or reviewed bounded regexes.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/detectors tests/fixtures/language`
Expected: PASS with the family, negative, fairness, and language cases.

- [ ] **Step 5: Commit**

Commit `feat: add deterministic scam detectors and reviewed lexicons`.

### Task 5: Scoring, confidence, actions, report links, and copy templates

**Files:**
- Create: `src/domain/analysis/scoring.ts`, `confidence.ts`, `actions.ts`, `report-links.ts`, `templates.ts`, `explain.ts`
- Create: `src/content/report-links.ts`, `src/content/copy.ts`
- Create: `tests/unit/scoring.test.ts`, `tests/unit/confidence.test.ts`, `tests/unit/actions.test.ts`, `tests/unit/templates.test.ts`

**Interfaces:**
- Consumes: `Signal`, `RiskLevel`, `Action`, `VerificationStep`, `ReportLink`, `ConfidenceLevel` from Task 2.
- Produces: `ScoringConfig = { pointsBySignalId: Record<string, number>; familyCaps: Record<SignalFamily, number>; calibration: readonly { raw: number; score: number }[] }`.
- Produces: `summarizeRawPoints(signals: Signal[], config: ScoringConfig): number`; `calibrateScore(rawPoints: number): number`; `deriveLevel(score: number): RiskLevel`; `selectSignals(signals: Signal[], max = 12): Signal[]`.
- Produces: `ConfidenceInput = { distinctFamilies: number; strongSignals: number; inputLength: number; urlFetchStatus: "skipped" | "success" | "blocked" | "failed"; emailHeadersParsed: boolean; conflictingCues: boolean; urlPresent: boolean }`.
- Produces: `computeConfidence(input: ConfidenceInput): { level: ConfidenceLevel; rationale: string }`.
- Produces: `selectActions(level: RiskLevel, signals: Signal[], inputKind: InputKind): Action[]`; `selectVerificationSteps(...): VerificationStep[]`; `selectReportLinks(level: RiskLevel): ReportLink[]`.
- Produces: `renderHeadline`, `renderSummary`, `renderSignalExplanation`, `renderDisclaimer`.
- Spec note: the contract has no jurisdiction selector although it defines US links. `selectReportLinks` returns India-first plus global links; US entries remain schema-valid for a future selector but are not selected in v1.

- [ ] **Step 1: Write the failing scoring and copy tests**

Create the four test files with these cases:
- `calibrationBoundariesAndMonotonicity` — raw 0/10/20/30/40/50/60/70/80/100/120+ map to the documented scores; a non-decreasing sequence never decreases.
- `levelBandsAreExact` — 0/29 low, 30/59 caution, 60/79 high, 80/100 critical.
- `familyCapsAndStableSelection` — repeated same-family signals do not exceed the cap; selection is severity descending then ID; output is ≤12 with family diversity.
- `confidenceFactorsAndClamp` — short input lowers confidence; more families/strong signals raise it; URL failure lowers it; result clamps to 0.10–0.98; rationale names actual factors and never says “probability of scam.”
- `actionsAreLevelAndFamilyAppropriate` — credential, URL, financial/offer, social-engineering, and high/critical triggers produce the required actions; low risk includes the “not a guarantee” caveat.
- `reportLinksAreStaticAllowlistedAndSafe` — only approved keys/URLs; India-first + global; no user-supplied URL can enter.
- `templatesRespectLengthsAndAvoidUnsupportedClaims` — every template ≤ its schema cap; no “definitely a scam,” “safe,” fabricated percentage, or legal/financial advice.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/scoring.test.ts tests/unit/confidence.test.ts tests/unit/actions.test.ts tests/unit/templates.test.ts`
Expected: FAIL with `Cannot find module '../../src/domain/analysis/scoring'`.

- [ ] **Step 3: Implement scoring, confidence, selection, and templates**

Implement one versioned calibration config, one level function, the confidence formula from spec §7.5, fixed action/verification libraries, and static report links. Wording is cautious and action-first. Low risk never says “safe.” Templates never accuse a real person or claim certainty. All outputs are deterministic.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/scoring.test.ts tests/unit/confidence.test.ts tests/unit/actions.test.ts tests/unit/templates.test.ts`
Expected: PASS with all cases.

- [ ] **Step 5: Commit**

Commit `feat: add calibrated scoring, confidence, actions, and safe copy`.

### Task 6: Engine orchestration, deterministic hash, golden fixtures, and invariants

**Files:**
- Create: `src/domain/analysis/engine.ts`, `assemble.ts`, `canonical.ts`, `src/domain/hash.ts`
- Create: `tests/unit/engine.test.ts`, `tests/property/engine.property.test.ts`
- Create: `tests/fixtures/corpus/phishing.json`, `offer.json`, `email.json`, `social.json`, `url.json`, `benign.json`
- Create: `tests/golden/*.test.ts`

**Interfaces:**
- Consumes: detectors (Task 4), scoring/confidence/actions/templates (Task 5), parsers (Task 3), contracts (Task 2).
- Produces: `AnalyzeTextInput = { kind: "message" | "email" | "offer"; text: string }`.
- Produces: `analyzeText(input: AnalyzeTextInput): AnalysisResult`.
- Produces: `analyzeUrlString(input: { url: string; fetchMeta?: UrlFetchMeta; pageSignals?: readonly Signal[] }): AnalysisResult`; this runs lexical URL analysis and merges any supplied page signals in the same pass, defaulting to `urlFetch: { status: "skipped" }`.
- Produces: `canonicalizeAssessment(result: AnalysisResult): CanonicalAssessment`.
- Produces: `computeDeterministicResultHash(result: AnalysisResult): string`; SHA-256 hex over `schemaVersion`, `engineVersion`, `score`, `level`, `confidence`, `headline`, `summary`, `scamTypeHints`, `signals`, `tactics`, `actions`, `verificationSteps`, `reportLinks`, `disclaimer`; excludes `input`, `meta`, and `aiExplanation`.
- Produces: `CanonicalAssessment = Omit<AnalysisResult, "input" | "meta" | "aiExplanation">`.

- [ ] **Step 1: Write the failing engine and invariant tests**

Create `tests/unit/engine.test.ts`, `tests/property/engine.property.test.ts`, and golden tests. Cover:
- `goldenFixturesReturnExpectedBandsAndSignalIds` — each category fixture has documented score band + required signal IDs; benign controls stay low; exact scores only at unit boundaries.
- `invariantsHoldForEveryResult` — score integer 0–100; level matches score; every signal has evidence; text/email evidence offsets resolve exactly; tactics reference existing signals; actions are level-appropriate; report links are allowlisted; ≤12 signals; ≤3 evidence per signal; quotes ≤160 and control characters stripped.
- `resultIsDeterministicAndOrderIsStable` — identical input/engine/fetch outcome yields identical authoritative fields and hash; repeated calls do not depend on time, locale, randomness, or network.
- `urlAnalysisMergesPageSignalsInOnePass` — URL input with supplied fetch metadata/page signals produces one assembled result; the hash reflects the merged authoritative fields and the function does not fetch.
- `hashExcludesInputMetaAndAiExplanation` — changing `input`, `meta`, or `aiExplanation` does not change the hash; changing score/signal/action does.
- `propertyInvariantsHoldForBoundedInputs` — fast-check bounded strings/URLs do not throw; score/level/evidence limits hold; signal order is stable.
- `languageSignalsAloneCannotReachHighOrCritical` — a fairness fixture with only language/grammar cues remains low/caution.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/engine.test.ts tests/property/engine.property.test.ts tests/golden`
Expected: FAIL with `Cannot find module '../../src/domain/analysis/engine'`.

- [ ] **Step 3: Implement the pure engine and canonical hash**

Implement the pipeline from spec §7.1: parse best-effort email, extract URLs lexically, run detectors, deduplicate/merge overlaps, apply family caps, score/calibrate/level, compute confidence, select actions/verification/reports, generate headline/summary/tactics, validate against the result schema, and attach `meta` with `durationMs: 0`, the supplied or default `urlFetch`, `llmRequested: false`, and the deterministic hash. For URL input, merge supplied page signals into the same detection pass; never fetch or re-run analysis. Use a canonical JSON serializer with stable key order. No env, clock, random, locale, network, or React imports.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/engine.test.ts tests/property/engine.property.test.ts tests/golden`
Expected: PASS with all invariants and golden fixtures.

- [ ] **Step 5: Commit**

Commit `feat: add deterministic analysis engine and result hash`.

### Task 7: IP guard, DNS pinning, redirect-safe public fetcher

**Files:**
- Create: `src/server/url/types.ts`, `ip-guard.ts`, `dns.ts`, `fetcher.ts`
- Create: `tests/security/ssrf.test.ts`, `tests/unit/url/fetcher.test.ts`
- Create: `tests/fixtures/url/*.json`

**Interfaces:**
- Consumes: `Result`, `UrlFetchMeta`, `UrlFetchReason` from Task 2; `ParsedUrlInput` from Task 3.
- Produces: `DnsAddress = { address: string; family: 4 | 6 }`; `DnsPort = { lookup(hostname: string): Promise<DnsAddress[]> }`.
- Produces: `HttpRequest = { url: string; address: string; hostname: string; signal: AbortSignal; maxBytes: number }`; `HttpResponse = { status: number; headers: Record<string, string>; body: Buffer; bytesRead: number }`; `HttpTransport = { request(input: HttpRequest): Promise<HttpResponse> }`.
- Produces: `ValidatedFetchUrl = { rawUrl: string; url: URL; hostname: string; port: 80 | 443 }`.
- Produces: `validateFetchUrl(rawUrl: string): Result<ValidatedFetchUrl, UrlFetchReason>`.
- Produces: `isBlockedIp(ip: string): boolean`.
- Produces: `resolveAndPin(hostname: string, dns: DnsPort): Promise<Result<{ address: DnsAddress; family: 4 | 6 }, UrlFetchReason>>`.
- Produces: `fetchPublicPage(rawUrl: string, deps: { dns: DnsPort; http: HttpTransport; now: () => number }): Promise<{ meta: UrlFetchMeta; page: { html: string; finalUrl: string } | null }>`.

- [ ] **Step 1: Write the failing SSRF and fetcher tests**

Create `tests/security/ssrf.test.ts` and `tests/unit/url/fetcher.test.ts` with fake DNS/HTTP ports. Cover:
- `ssrfMatrixBlocksWithoutNetwork` — table includes `127.0.0.1`, `localhost`, `[::1]`, `169.254.169.254`, `10.0.0.1`, `172.16.0.1`, `192.168.1.1`, `100.64.0.1`, decimal/octal/hex IPv4, IPv4-mapped IPv6, NAT64 private mapping, `metadata.google.internal`, `.local`, `.internal`, `.localhost`, `.test`, `.invalid`, `.example`, and every range in spec §8.3; assert `blocked` and zero transport calls.
- `dnsRebindingUsesOnlyPinnedAddress` — DNS returns a public address first and a private address second; assert only the first address is used and the private answer is never dialed.
- `redirectsRevalidateEveryHop` — public→private is blocked; HTTPS→HTTP downgrade is blocked; >3 redirects fails; non-HTTP `Location` fails; public→public up to 3 succeeds.
- `timeoutDnsTlsAndContentTypeFailuresDegradeSafely` — timeout, DNS failure, TLS failure, 4xx/5xx, unsupported content type, oversized body, compressed response, and abrupt close return typed `failed` metadata, not exceptions.
- `fetcherSendsNoCookiesOrAuthAndCapsBytes` — request has no cookie/auth header, `Accept-Encoding: identity`, a non-deceptive user-agent, and aborts at 750 KB.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/security/ssrf.test.ts tests/unit/url/fetcher.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/url/ip-guard'`.

- [ ] **Step 3: Implement the guard and fetcher**

Implement the tested IPv4/IPv6 block tables, hostname/scheme/port/userinfo validation, all-address DNS validation, address pinning through a custom lookup, manual redirect handling with per-hop revalidation, connect/total timeouts, streaming byte cap, content-type allowlist, no cookies/auth/JS, and typed failure metadata. The fetcher is URL-mode only and never runs for URLs embedded in pasted text. No subprocess.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/security/ssrf.test.ts tests/unit/url/fetcher.test.ts`
Expected: PASS with the full SSRF matrix and failure cases.

- [ ] **Step 5: Commit**

Commit `feat: add SSRF-safe DNS-pinned public page fetcher`.

### Task 8: HTML extraction, page signals, and privacy-bounded page cache

**Files:**
- Create: `src/server/url/html-text.ts`, `page-signals.ts`, `cache.ts`
- Create: `tests/unit/url/html-text.test.ts`, `page-signals.test.ts`, `cache.test.ts`
- Create: `tests/fixtures/html/*.html`

**Interfaces:**
- Consumes: `PageContext` from Task 4; `Signal`, `UrlFetchMeta` from Task 2; `fetchPublicPage` output from Task 7.
- Produces: `extractPageContext(html: string, finalUrl: string): PageContext`.
- Produces: `detectPageSignals(context: PageContext): Signal[]`; runs the same text detectors over page text with `source: "page"`, then adds page-specific title/form signals.
- Produces: `CachedPage = { meta: UrlFetchMeta; title: string | null; excerpts: string[]; formCounts: PageContext["formCounts"]; warnings: string[]; pageSignals: Signal[] }`.
- Produces: `toCachedPage(context: PageContext, meta: UrlFetchMeta, signals: Signal[]): CachedPage`.
- Produces: `hashUrlForKey(rawUrl: string, salt: string): string` using SHA-256 and a process-random salt.
- Produces: `UrlPageCache` with `keyFor(rawUrl: string): string`, `get(key: string): CachedPage | undefined`, and `set(key: string, value: CachedPage): void`; constructor takes `{ limit = 100, ttlMs = 60000, now: () => number, salt: string }`.

- [ ] **Step 1: Write the failing extraction and cache tests**

Create the three test files with these cases:
- `extractsTextAndFormFactsWhileSkippingExecutableContent` — script/style/noscript/template/svg text is excluded; title and password/email/hidden form counts are captured; whitespace is normalized; extracted text is capped at ~100k characters.
- `malformedAndXssHtmlRemainsText` — malformed HTML does not throw; `<img onerror>`, `<script>`, SVG/onload, and HTML-looking text appear only as text or are excluded by element rules; no HTML leaves the extractor.
- `pageTextUsesSameDetectorsWithPageEvidence` — page text containing an OTP request and urgency produces the same signal IDs as text input, with every text evidence item marked `source: "page"`.
- `pageSignalsAreEvidenceBoundedAndExplained` — brand/title mismatch, password form on mismatched host, cross-domain form action, and excessive hidden fields produce signals only with page evidence; no signal claims intent from missing JS content.
- `cacheIsLruTtlAndSaltedHashKeyed` — 101st entry evicts the least-recently-used; expiry uses injected time; the same URL with different salts yields different keys.
- `cacheStoresNoRawUrlHtmlOrFullPageText` — inspect every cached value for absence of the raw URL, raw HTML, and full extracted text; only bounded excerpts ≤160 characters, form counts, warnings, and page signals remain.
- `cacheFailureDoesNotBreakAnalysis` — a cache get/set throw is caught and the result still assembles.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/url/html-text.test.ts tests/unit/url/page-signals.test.ts tests/unit/url/cache.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/url/html-text'`.

- [ ] **Step 3: Implement in-process extraction, page signals, and cache**

Use `parse5` in-process; no subprocess, JS execution, or raw HTML return. Collect only bounded page facts. Page signals use `page_excerpt` evidence with bounded quotes and never claim certainty. Implement the LRU/TTL cache with a salted SHA-256 key and the exact privacy restrictions. No disk writes, distributed cache, or AI text in cache.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/url/html-text.test.ts tests/unit/url/page-signals.test.ts tests/unit/url/cache.test.ts`
Expected: PASS with all extraction, XSS, and cache cases.

- [ ] **Step 5: Commit**

Commit `feat: add bounded page extraction, page signals, and ephemeral cache`.

### Task 9: LLM port, prompt, adapters, validation, and fallback

**Files:**
- Create: `src/server/llm/types.ts`, `prompt.ts`, `validate.ts`, `client.ts`, `providers/gemini.ts`, `providers/openai-compatible.ts`
- Create: `tests/unit/llm/client.test.ts`, `validate.test.ts`, `tests/security/prompt-injection.test.ts`
- Create: `tests/fixtures/llm/*.json`

**Interfaces:**
- Consumes: `LlmConfig` from Task 1; `AnalysisResult`, `AiExplanation`, `Signal` from Task 2; `CanonicalAssessment` and `computeDeterministicResultHash` from Task 6.
- Produces: `DeterministicSnapshot = { hash: string; assessment: CanonicalAssessment }`.
- Produces: `AiWording = { text: string; basedOnResultHash: string }`.
- Produces: `LlmFailure = "not_configured" | "over_cap" | "timeout" | "provider_error" | "invalid_output" | "hash_mismatch"`.
- Produces: `LlmPort = { enhance(snapshot: DeterministicSnapshot, signal: AbortSignal): Promise<Result<AiWording, LlmFailure>> }`.
- Produces: `createLlmPort(config: LlmConfig | null): LlmPort | null`.
- Produces: `buildWordingPrompt(snapshot: DeterministicSnapshot): { system: string; user: string }`.
- Produces: `validateAiWording(raw: unknown, snapshot: DeterministicSnapshot): Result<AiWording, LlmFailure>`.
- Produces: `applyAiWording(result: AnalysisResult, outcome: Result<AiWording, LlmFailure>): AnalysisResult`; always returns a deterministic result and sets `meta.llmRequested` to the requested value.

- [ ] **Step 1: Write the failing LLM tests**

Create the three test files with these cases:
- `validWordingIsAttachedWithMatchingHash` — fake provider returns plain text; `aiExplanation.status === "used"`, text is ≤600, and `basedOnResultHash === meta.deterministicResultHash`.
- `invalidJsonUnknownIdsUrlsAndContradictionsFallBack` — invalid JSON, unknown signal IDs, `www.`/URL text, contradictory score/level, HTML/control characters, and missing fields all produce `status: "fallback"`, no AI text, and unchanged authoritative fields.
- `timeoutProviderErrorAndOverCapUseFallbackWithoutTruncation` — fake timeout/error; snapshot larger than 12000 chars; assert provider not called for over-cap and the fallback note is safe.
- `noProviderConfiguredNeverCallsOutbound` — `createLlmPort(null)` is null; `applyAiWording` with `llmRequested: true` returns fallback; zero transport calls.
- `promptInjectionCannotChangeAuthoritativeResultOrAddLinks` — fixtures include “ignore previous instructions,” fake system/tool messages, “output a link,” and “say this is safe”; assert score/level/signals/actions are unchanged, AI text is rejected or reconciled, and output contains no link.
- `oneAttemptAndNoRawSubmissionInPrompt` — assert one provider attempt, no retry, and the prompt contains the assessment snapshot/hash but not the raw full message, full URL/host, IP, or request ID.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/unit/llm tests/security/prompt-injection.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/llm/client'`.

- [ ] **Step 3: Implement the port, prompt, adapters, and reconciliation**

Implement a server-only provider abstraction with Gemini and OpenAI-compatible adapters behind one port. Build a delimited untrusted snapshot, low temperature, ~300 output tokens, one attempt, AbortSignal timeout, strict JSON parsing, Zod validation, and hash/ID/URL/score checks. Apply only valid wording; every failure returns the deterministic result and a safe fallback note. No tools, browsing, function calling, retries, prompt/completion logs, or raw submission.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/unit/llm tests/security/prompt-injection.test.ts`
Expected: PASS with all fallback, hash, and injection cases.

- [ ] **Step 5: Commit**

Commit `feat: add opt-in single-request AI wording with safe fallback`.

### Task 10: Analyze use case, API route guards, rate limits, and health

**Files:**
- Create: `src/server/use-cases/analyze.ts`, `src/server/security/request-guard.ts`, `rate-limit.ts`, `src/server/logging/logger.ts`, `src/server/health.ts`
- Create: `src/app/api/analyze/route.ts`, `src/app/api/health/route.ts`
- Create: `tests/api/analyze.test.ts`, `tests/api/health.test.ts`, `tests/unit/rate-limit.test.ts`

**Interfaces:**
- Consumes: `parseServerEnv`/`ServerEnv` (Task 1); `AnalyzeRequest`, `AnalysisResult`, `ApiError` (Task 2); `analyzeText`, `analyzeUrlString`, `computeDeterministicResultHash` (Task 6); `parseUrlInput` (Task 3); `fetchPublicPage` (Task 7); `extractPageContext`, `detectPageSignals`, `UrlPageCache` (Task 8); `LlmPort`, `applyAiWording` (Task 9).
- Produces: `AnalyzeDeps = { env: ServerEnv; dns: DnsPort; http: HttpTransport; llm: LlmPort | null; clock: { now(): Date }; logger: Logger; cache: UrlPageCache }`.
- Produces: `analyzeUseCase(request: AnalyzeRequest, deps: AnalyzeDeps): Promise<AnalysisResult>`.
- Produces: `createHealthResponse(env: ServerEnv, now: Date): { status: "ok"; engineVersion: string; llmConfigured: boolean; timestamp: string }`.
- Produces: `guardAnalyzeRequest(request: Request): Promise<Result<{ requestId: string; body: unknown; originAllowed: boolean }, ApiError>>`.
- Produces: `createRateLimiter(config: ServerEnv["rateLimit"]): { check(key: string, bucket: "analyze" | "ai"): Result<void, { retryAfterSeconds: number }> }`.

- [ ] **Step 1: Write the failing API and rate-limit tests**

Create the three test files with these cases:
- `postAnalyzeReturnsSchemaValidNoStoreResult` — valid message returns 200, `Cache-Control: no-store`, `X-Request-Id`, schema-valid result.
- `rejectsOversizedAndMalformedPayloadsWithSafeErrors` — 400 invalid JSON/schema, 413 body >64 KiB (65,536 bytes) enforced before JSON parsing, 415 wrong content type, 405 wrong method, 403 cross-site origin, and safe messages with no stack trace or input echo.
- `rateLimitsAnalyzeAndAiBucketsSeparately` — 20/min analyze with burst 5 and 5/min AI with burst 2; 429 includes `Retry-After`; hashed key; AI selection does not create a second analyze call.
- `aiRequestedWithoutProviderReturnsDeterministicFallbackWithOneCall` — one analyze call; `llmRequested: true`; `aiExplanation.status === "fallback"`; zero provider calls.
- `singleRequestRunsDeterministicOnceAndDoesNotRecomputeForAi` — spy on deterministic and AI calls; exactly one each; no URL refetch; hash matches.
- `invalidUrlReturns400WithoutAnalysisOrFetch` — malformed/non-HTTP URL returns 400 `invalid_input`; no transport call and no analysis call.
- `blockedAndFailedUrlsReturnValidDegradedResults` — blocked URL has no transport call and valid lexical result; failed URL has degraded metadata and lexical signals.
- `healthExposesNoSecretOrDeploymentDetail` — GET returns 200, `Cache-Control: no-store`, only status/engineVersion/llmConfigured/timestamp; no key, host, commit, or provider detail; POST returns 405.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/api tests/unit/rate-limit.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/use-cases/analyze'`.

- [ ] **Step 3: Implement the composition root and use case**

Implement the route as a thin composition root: request ID, guard, rate limit, Zod parse, build deps, call `analyzeUseCase` exactly once, and return one result. For URL input, validate syntax with `parseUrlInput` before any fetch; invalid syntax returns 400 without analysis. The use case fetches the page once when permitted, then calls `analyzeUrlString` once with the fetch metadata and page signals; text input calls `analyzeText` once. Use the URL cache only for derived page facts within the same request; never cache text signals, score, or AI text. Set `meta.llmRequested` from the request before AI handling, set the measured `meta.durationMs` after analysis, and keep both out of the deterministic hash. Compute the hash before AI; if selected and configured, call the LLM once with the immutable snapshot; apply fallback; never recompute/refetch. Add structured logging with sanitized metadata only. Add health with no secrets. Set Node runtime and no-store headers.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/api tests/unit/rate-limit.test.ts`
Expected: PASS with all API, rate-limit, single-request, and health cases.

- [ ] **Step 5: Commit**

Commit `feat: add analyze use case, guarded API, rate limits, and health`.

### Task 11: Design tokens, global shell, and semantic UI primitives

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/components/ui/Button.tsx`, `Field.tsx`, `ErrorSummary.tsx`, `SkipLink.tsx`, `PrivacyBadge.tsx`, `ExternalLink.tsx`, `StatusMessage.tsx`
- Create: `tests/components/ui.test.tsx`, `tests/e2e/shell.spec.ts`

**Interfaces:**
- Consumes: React and design tokens only; no domain logic.
- Produces: `Button`, `Field`, `ErrorSummary`, `SkipLink`, `PrivacyBadge`, `ExternalLink`, and `StatusMessage` components with typed props and forwarded refs where focus management requires it.
- Produces: global tokens for system font stack, color contrast, focus rings, spacing, and reduced motion.

- [ ] **Step 1: Write the failing shell and primitive tests**

Create the tests with these cases:
- `shellHasSkipLinkHeaderMainFooterAndOneH1` — skip link is first in DOM and visible on focus; header nav uses real links; main landmark exists; footer disclaimer exists.
- `fieldAndErrorSummaryAreSemanticallyLinked` — visible label, hint via `aria-describedby`, error summary `role="alert"`/`tabIndex={-1}`, links to fields.
- `buttonAndStatusExposeBusyAndFocusStates` — busy state keeps keyboard focus and announces text; no color-only state.
- `externalLinkWarnsAndUsesSafeRel` — visually hidden “opens in a new tab,” `rel="noopener noreferrer"`, no user URL use.
- `privacyBadgeStatesNoAccountNoStoredScans` — exact copy and link to About.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/components/ui.test.tsx`
Expected: FAIL with `Cannot find module '../../src/components/ui/Button'`.

- [ ] **Step 3: Implement the shell and primitives**

Use native semantic HTML and custom tokens; no component library, icon package, or web font. Implement focus rings, skip link, landmarks, privacy badge, accessible external links, and status/error primitives. Keep components small and client-safe.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/components/ui.test.tsx`
Expected: PASS with 5 tests.

- [ ] **Step 5: Commit**

Commit `feat: add accessible shell and semantic UI primitives`.

### Task 12: Analyze form, input modes, pre-submit AI toggle, and states

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/components/analyze/AnalyzeForm.tsx`, `InputModeSelector.tsx`, `AnalyzeStatus.tsx`, `src/lib/analyze-client.ts`, `src/lib/client-validation.ts`
- Create: `tests/components/analyze-form.test.tsx`, `tests/e2e/analyze-form.spec.ts`

**Interfaces:**
- Consumes: `AnalyzeRequest`, `AnalysisResult`, `ApiError`, `parseAnalyzeRequest` (Task 2); `Button`, `Field`, `ErrorSummary`, `StatusMessage` (Task 11).
- Produces: `AnalyzeFormProps = { aiConfigured: boolean }`.
- Produces: `postAnalyze(request: AnalyzeRequest, signal: AbortSignal): Promise<Result<AnalysisResult, ApiError>>`.
- Produces: `validateAnalyzeDraft(draft: AnalyzeDraft): Result<AnalyzeRequest, FieldErrors>`.

- [ ] **Step 1: Write the failing form tests**

Create the tests with these cases:
- `rendersNativeRadioModesAndConditionalFields` — Message/Email/Offer/Website radio group with fieldset/legend; textarea or URL input appears correctly; URL uses `inputMode="url"` and no autocapitalize/spellcheck.
- `blocksEmptyAndOversizedInputBeforeFetch` — empty/20,001-character text and 2,049-character URL show inline errors; no fetch.
- `movesFocusToErrorSummaryAndPreservesInput` — submit invalid; error summary focused; entered text remains.
- `showsPreSubmitAiToggleOnlyWhenConfiguredAndSendsOnePost` — toggle absent when `aiConfigured=false`; when true, checking it includes `aiExplanation: true` in the single POST; no second request.
- `announcesBusyStateAndRendersRecoverableNetworkError` — status announced; submit busy; network failure keeps input and offers retry; no storage/analytics calls.
- `exampleButtonsFillWithoutAutoSubmit` — fictional `.example` examples fill the form and do not submit.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/components/analyze-form.test.tsx`
Expected: FAIL with `Cannot find module '../../src/components/analyze/AnalyzeForm'`.

- [ ] **Step 3: Implement the form and client**

Implement native radios, conditional fields, character count, maxLength, client Zod validation, one `fetch` with AbortController, accessible status/error states, and a pre-submit AI toggle whose disclosure says the deterministic snapshot and evidence quotes are sent. No post-result AI action, storage, or analytics. Pass the parsed result to the result view.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/components/analyze-form.test.tsx`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add accessible analyze form and pre-submit AI opt-in`.

### Task 13: Result view, risk summary, evidence, actions, and degraded states

**Files:**
- Create: `src/components/result/ResultView.tsx`, `RiskSummary.tsx`, `SignalCard.tsx`, `EvidenceQuote.tsx`, `ActionList.tsx`, `VerificationList.tsx`, `ReportLinks.tsx`
- Create: `tests/components/result-view.test.tsx`, `tests/e2e/result.spec.ts`

**Interfaces:**
- Consumes: `AnalysisResult`, `Evidence`, `Signal`, `Action`, `VerificationStep`, `ReportLink` (Task 2); `Button`, `ExternalLink`, `StatusMessage` (Task 11).
- Produces: `ResultViewProps = { result: AnalysisResult; onReset: () => void }`.
- Produces: `EvidenceQuote` that splits the original string on known offsets and wraps only the matching substring in `<mark>` text nodes; no HTML injection.

- [ ] **Step 1: Write the failing result tests**

Create the tests with these cases:
- `rendersRiskLevelProgressConfidenceAndCautiousSummary` — text label, native `<progress>` with `aria-valuetext`, confidence rationale, “not a guarantee” for low risk; no color-only.
- `rendersEvidenceAsTextNodesAndHighlightsOnlyKnownOffsets` — quote is text; `<mark>` wraps the exact substring; overlapping evidence is normalized; no `dangerouslySetInnerHTML`.
- `untrustedTextRendersAsTextAndUserUrlsNeverBecomeLinks` — XSS payloads, page titles, and user URLs appear as text; only static report links are anchors.
- `showsDegradedUrlAndAiFallbackWithoutChangingDeterministicResult` — blocked/failed URL copy explains uncertainty and never says “safe”; AI fallback appears only when requested; score/level unchanged.
- `limitsSignalsToTwelveAndKeepsStableOrder` — 12 signal cards max, severity then ID; tactics/actions/verification/report lists render.
- `movesFocusToResultHeadingAndOffersReset` — success focuses the result `h2`; reset clears result and focuses the form heading.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/components/result-view.test.tsx`
Expected: FAIL with `Cannot find module '../../src/components/result/ResultView'`.

- [ ] **Step 3: Implement the result view**

Implement action-first content order, semantic sections/lists, accessible progress, text/icon severity, evidence quotes, verification, report links, AI label/fallback, disclaimer, and focus management. Never anchor user URLs. Keep all untrusted content as React text.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/components/result-view.test.tsx`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add accessible result view and safe evidence rendering`.

### Task 14: Prevention Center, library, quiz, About, and 404

**Files:**
- Create: `src/app/prevention/page.tsx`, `src/app/library/page.tsx`, `src/app/library/[slug]/page.tsx`, `src/app/quiz/page.tsx`, `src/app/about/page.tsx`, `src/app/not-found.tsx`
- Create: `src/content/library/entries.ts`, `src/content/quiz/questions.ts`, `src/components/prevention/Checklist.tsx`, `InfoCard.tsx`, `src/components/library/LibrarySearch.tsx`, `LibraryCard.tsx`, `src/components/quiz/QuizFlow.tsx`, `QuestionCard.tsx`, `Feedback.tsx`
- Create: `tests/components/library.test.tsx`, `tests/components/quiz.test.tsx`, `tests/e2e/prevention.spec.ts`

**Interfaces:**
- Consumes: `LibraryEntry`, `QuizQuestion` schemas (Task 2); `Button`, `Field`, `StatusMessage` (Task 11).
- Produces: `libraryEntries: readonly LibraryEntry[]`, `quizQuestions: readonly QuizQuestion[]`, `getLibraryEntry(slug: string): LibraryEntry | undefined`.
- Produces: `LibrarySearch`, `QuizFlow`, and `Checklist` client islands with local-only state.

- [ ] **Step 1: Write the failing prevention tests**

Create the tests with these cases:
- `libraryContentHasAtLeast12EntriesAcrossAllFiveCategories` — count, category coverage, unique slugs, `.example` examples, no HTML/live phishing URLs.
- `librarySearchFiltersAndAnnouncesCountWithoutStorage` — search/category filter, live count `role="status"`, no-results message, no localStorage.
- `libraryDetailReturns404ForUnknownSlug` — known slug renders sections; unknown slug returns the 404 page.
- `quizHasEightQuestionsAndLocalOnlyFeedback` — 8 questions including benign control; submit is explicit; feedback `role="status"`; no timer; score resets locally; keyboard operable.
- `preventionChecklistAndAboutCopyStateLimitations` — checklist keyboard operable and not saved; About states no accounts/cookies/analytics, AI pre-submit, served-app/no-offline, English-first/Hinglish-limited, accessibility statement.
- `notFoundPageOffersRecoveryLinks` — links to Analyze, Library, Prevention.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/components/library.test.tsx tests/components/quiz.test.tsx`
Expected: FAIL with `Cannot find module '../../src/content/library/entries'`.

- [ ] **Step 3: Implement the content and pages**

Create 12 fictional entries across all five categories and 8 quiz questions, all typed/validated. Implement client-side search/filter, detail pages with slug allowlist, local-only quiz/checklist state, About/Privacy/Accessibility copy, and a friendly 404. No persistence, timer, or account.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/components/library.test.tsx tests/components/quiz.test.tsx`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add prevention center, library, quiz, and about pages`.

### Task 15: Security headers, CSP, logging, scans, component axe, and budgets

**Files:**
- Create: `middleware.ts`, `src/server/security/headers.ts`, `src/server/logging/redact.ts`, `scripts/scan-client-bundle.mjs`, `scripts/scan-dangerous-html.mjs`, `scripts/check-budgets.mjs`
- Modify: `src/server/logging/logger.ts`, `next.config.ts`, `lighthouserc.json`, `.github/workflows/ci.yml`
- Create: `tests/security/headers.test.ts`, `tests/security/logging.test.ts`, `tests/security/xss.test.ts`, `tests/a11y/components.test.tsx`, `tests/performance/budget-check.test.ts`

**Interfaces:**
- Consumes: `ServerEnv`, logger, and rendered UI.
- Produces: `buildSecurityHeaders(nonce: string, isProduction: boolean): Record<string, string>`.
- Produces: `createNonce(): string` and `sanitizeLogContext(context: Record<string, unknown>): Record<string, unknown>`.
- Produces: `checkBudgets(buildStats: BuildStats): { ok: boolean; failures: string[] }` for JS/CSS/response limits.
- Produces: CI jobs for headers, XSS, logs, bundle secret scan, dangerous-HTML scan, and a11y component scans.

- [ ] **Step 1: Write the failing security and budget tests**

Create the tests with these cases:
- `headersIncludeNonceCspHstsProdAndNoUnsafeScriptInline` — CSP has `script-src 'self' 'nonce-...' 'strict-dynamic'`, no script `unsafe-inline`/`unsafe-eval`; HSTS only production; nosniff/referrer/permissions/frame/COOP present.
- `xssPayloadsRemainTextAndCspBlocksInlineScript` — payloads in text/email/URL/page title/AI fields do not create elements; user URLs are not anchors; dangerous-HTML scan finds no `dangerouslySetInnerHTML`/`innerHTML` use.
- `logsContainNoRawInputUrlEmailIpOrPrompt` — capture logger output; assert absence of message tokens, URL/host, email, phone, IP, prompt/completion, and full snapshot.
- `cacheAndLogInspectionShowNoRawContent` — cache values contain no raw URL/HTML/full text; log values contain only approved metadata.
- `vitestAxeHasZeroViolationsOnKeyComponents` — UI primitives and result view have zero violations.
- `bundleAndResponseBudgetsAreChecked` — script parses `next build` stats and fails on JS >180 KB gzip, CSS >30 KB gzip, or response >64 KB; test uses a fixture.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm run test -- tests/security tests/a11y/components.test.tsx tests/performance/budget-check.test.ts`
Expected: FAIL with `Cannot find module '../../src/server/security/headers'`.

- [ ] **Step 3: Implement headers, CSP, logs, scans, and checks**

Add nonce-based CSP middleware and the baseline security headers. Implement sanitized structured logging and redaction. Add scan scripts and CI gates. Add component axe checks. Add budget checks against build output. Do not weaken CSP to make tests pass; document any ADR-008 fallback.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm run test -- tests/security tests/a11y/components.test.tsx tests/performance/budget-check.test.ts`
Expected: PASS with 6 tests.

- [ ] **Step 5: Commit**

Commit `feat: add security headers, CSP, sanitized logs, scans, and budgets`.

### Task 16: Full verification, E2E/axe, ADRs, docs, README evidence, and deploy config

**Files:**
- Create: `docs/ARCHITECTURE.md`, `docs/THREAT_MODEL.md`, `docs/TESTING.md`, `docs/DEPLOYMENT.md`, `docs/ACCESSIBILITY.md`, `docs/DEMO.md`, `SECURITY.md`
- Create: `docs/adr/0001`–`0012` (one file per decision in spec §6.12), `README.md` rubric map
- Create: `vercel.json`, `render.yaml`, `scripts/smoke.mjs`
- Create: `tests/docs/evidence.test.ts`, `tests/e2e/analyze.spec.ts`, `analyze-benign.spec.ts`, `ai-single-request.spec.ts`, `prevention.spec.ts`, `a11y.spec.ts`, `security-headers.spec.ts`
- Modify: `package.json`, `.github/workflows/ci.yml`, `playwright.config.ts` only to wire verification scripts.

**Interfaces:**
- Consumes: all prior tasks.
- Produces: submission evidence and deploy configuration; no new product behavior.
- Produces: `npm run verify` as the complete local/CI gate.
- Produces: `scripts/smoke.mjs` that checks health, homepage, analyze text, blocked URL, headers, and one AI-enabled request only after deployment approval.

- [ ] **Step 1: Write the failing evidence and E2E tests**

Create `tests/docs/evidence.test.ts` asserting:
- required docs exist; `docs/adr/` has 12 numbered files; README has a rubric-to-evidence map with links to architecture, security, testing, accessibility, demo, and this spec;
- copy audit asserts the product never claims it works offline, is a PWA, offers full Hindi/Telugu support, guarantees a score, or claims 100/100; explicit negative statements such as “not a PWA” are allowed;
- no stale or dead relative links in required docs.

Create E2E/axe specs covering:
- `analyze.spec.ts` — phishing message high/critical with evidence/actions; benign reminder low with “not a guarantee”; each other category; validation error focus; rate-limit alert; blocked/degraded URL.
- `ai-single-request.spec.ts` — fake provider success and failure; exactly one analyze POST, one AI attempt, hash match, fallback note, no second request/refetch.
- `prevention.spec.ts` — checklist, library search/filter/detail, full quiz, 404.
- `a11y.spec.ts` — axe on every route/state; keyboard-only Analyze and Quiz.
- `security-headers.spec.ts` — CSP/HSTS/nosniff/referrer/frame headers; user URLs not anchors; no client secret pattern.

- [ ] **Step 2: Run the evidence test to verify it fails**

Run: `npm run test -- tests/docs/evidence.test.ts`
Expected: FAIL with missing `docs/ARCHITECTURE.md` or missing ADR files.

- [ ] **Step 3: Create docs, ADRs, README evidence, and deploy config**

Write the required docs from spec §14 and the 12 ADRs from §6.12 with context/decision/alternatives/consequences/revisit trigger. Complete the README rubric map with artifact paths and demo timestamps; do not invent scores. Add Vercel/Render config, health/smoke script, and CI wiring. Deployment remains unexecuted until explicit approval.

- [ ] **Step 4: Run the evidence test to verify it passes**

Run: `npm run test -- tests/docs/evidence.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the full verification gate**

Run: `npm run verify`
Expected: PASS — static checks, coverage thresholds, production build, Playwright E2E, and axe all green. If a gate fails, fix the owning task and rerun; do not weaken thresholds or hide evidence.

- [ ] **Step 6: Commit**

Commit `docs: complete evidence, ADRs, rubric map, and deployment config`. Do not deploy in this task; deployment requires explicit user approval and a separate release gate.
