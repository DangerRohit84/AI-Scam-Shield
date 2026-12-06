# Accessibility

## Target

WCAG 2.2 Level AA for the served application. Accessibility is treated as a product requirement, not a post-deploy audit. The app uses native semantics, visible focus, no color-only meaning, and explicit status announcements.

## WCAG 2.2 AA mapping

| Criterion area | Implementation | Evidence |
| --- | --- | --- |
| 1.1 Text alternatives | Decorative SVGs are hidden; informative controls have text labels; no image-only actions | Component tests; source review |
| 1.3 Adaptable | Landmarks (`header`/`nav`/`main`/`footer`), heading order, lists, fieldsets/legends for mode selection, table-free layout | `tests/app/shell.test.tsx`, component tests, axe |
| 1.4 Distinguishable | Contrast-checked tokens, visible focus rings, text labels plus color, 200% zoom/reflow target, reduced-motion media query | `src/app/globals.css`; automated axe; manual zoom item below |
| 2.1 Keyboard accessible | All actions are native buttons, links, radios, checkbox, inputs; no keyboard traps; skip link | `tests/e2e/a11y.spec.ts` keyboard flows |
| 2.2 Enough time | No timer in the quiz; no session expiry; requests can be retried | Quiz component test; API tests |
| 2.4 Navigable | Skip link, descriptive page titles, one `h1` per page, focus moved to result heading, error summary linked to fields, 404 page | `tests/components/`, `tests/e2e/` |
| 2.5 Input modalities | Native controls meet target size tokens; no drag/path gesture required; mode radios are labeled | CSS review; axe; keyboard E2E |
| 3.1 Readable | English-first copy; limited Hinglish phrase set is labeled as limited, never full language support | Copy audit in `tests/docs/evidence.test.ts` |
| 3.2 Predictable | No context change on focus; mode changes only swap the input; submit is explicit | Component tests |
| 3.3 Input assistance | Labels, hints, character counts, inline errors, error summary with focus, no color-only errors | Analyze form tests; axe |
| 3.3.8 Accessible authentication | No login or cognitive test | Product scope |
| 4.1 Compatible | Native roles first; `aria-live` used only for status; `aria-describedby` links hints/errors; busy state announced once | Component tests; axe |
| 4.1.3 Status messages | Submit status and quiz feedback are announced without moving focus unexpectedly | `tests/components/analyze-form.test.tsx`, quiz tests |

## Automated evidence

- `tests/a11y/components.test.tsx` runs `vitest-axe` on representative components with color-contrast disabled only because jsdom has no canvas.
- `tests/e2e/a11y.spec.ts` runs `@axe-core/playwright` on every route and key result state with real Chromium layout.
- `tests/e2e/analyze.spec.ts` and `tests/e2e/a11y.spec.ts` cover keyboard-only Analyze and Quiz flows.
- `npm run test:a11y` runs the tagged axe suite against the production build.
- Results are generated from the current commit by `npm run verify`; the task report records the final pass/fail. No score is claimed here.

## Manual checklist

| Check | Status for this commit |
| --- | --- |
| Keyboard-only Analyze (mode switch, example, validation, submit, result reset) | Automated Playwright coverage in `tests/e2e/a11y.spec.ts`; manual repeat not separately recorded |
| Keyboard-only Quiz (choose, submit, next, result) | Automated Playwright coverage; manual repeat not separately recorded |
| Screen reader pass (NVDA/VoiceOver) | Not recorded for this commit |
| 200% text zoom and 400% reflow | Not recorded for this commit |
| Forced colors / Windows high contrast | Not recorded for this commit |
| Reduced motion | CSS media query present; manual OS-level check not recorded |
| Color contrast | Automated axe only; manual spot-check not recorded |
| Focus visible on every interactive element | CSS and component/E2E assertions; manual sweep not recorded |

The manual items are release gates, not substitute claims. If they are not completed before submission, the README and demo must mark them as pending rather than implying they passed.

## Known limitations

- The app is a served web app. There is no offline mode, installable app, or service worker.
- English-first content; the reviewed Hinglish/transliterated phrase set is limited and may miss variants. There is no full Hindi or Telugu support.
- A low risk result is not a guarantee. A blocked or failed URL fetch limits the evidence and is announced in the result.
- The optional AI wording depends on a provider and network. Its absence never blocks the deterministic result.
- In-memory rate limits can produce a 429; the UI announces the retry guidance and preserves the entered content.

## Reporting a barrier

Use the repository's issue tracker or security advisory path described in [SECURITY.md](../SECURITY.md). Include the page, browser, assistive technology, and expected behavior. Do not include real message content or personal data in a public report.
