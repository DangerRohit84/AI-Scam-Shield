# Three-Minute Demo

## Status

The demo video and screenshots are not recorded in this repository. Deployment is pending explicit approval, so no live URL is shown. The timestamps below are the script target, not a recording. Replace them with actual video timestamps only after recording; never imply a recording exists before it does.

## Audience and goal

Audience: a person who receives suspicious messages and an evaluator checking whether the product is useful, safe, and honest.

Goal: show one urgent message becoming an explainable, actionable result; show a benign control; show URL safety degradation; show prevention content; show evidence without claiming a score.

## Before recording

- Use a production build: `npm run build && npm run start`.
- Use only fictional content and reserved `.example` domains. No real PII, live phishing URLs, logos, or screenshots of real accounts.
- If AI is configured, use a test provider or a low-cost request. If not, show the deterministic-only state and say so.
- Have a recorded fallback ready for venue network or provider failure.
- Do not open developer tools during the demo. Do not claim a rubric score.

## Script

| Time | Beat | What to show | Expected observation |
| --- | --- | --- | --- |
| 0:00-0:20 | Hook | Home page and Analyze form | "Scams do not look like scams; they look urgent. This gives a private, explainable second opinion." |
| 0:20-0:50 | Core | Paste the KYC/OTP message below, submit | High or critical band; confidence; evidence quotes; tactics; actions. The exact score is not announced unless measured. |
| 0:50-1:15 | Explain and act | Scroll through signals, verification, report guidance | Evidence is quoted as text; user URL is not an anchor; actions say verify through an official app or known number; no claim that the site is safe |
| 1:15-1:35 | Benign control | Paste the benign reminder below, submit | Low band with "not a guarantee"; no invented certainty |
| 1:35-1:55 | AI wording (if configured) | Before submit, tick "Also simplify wording with AI" on the KYC message | The AI section is labeled non-authoritative; score/level/signals unchanged; one request. If unconfigured, show that the toggle is absent and say AI is disabled. Never claim offline operation. |
| 1:55-2:15 | URL safety | Website mode: scan a reserved `.example` lookalike, then a private/blocked URL | Lexical signals and a degraded/blocked note; no fetch claim; explicit "not a judgement about the site" |
| 2:15-2:35 | Prevention | Library search, one detail page, quiz feedback, checklist | Search announces the count; quiz has no timer and no storage; checklist is usable by keyboard |
| 2:35-2:50 | Evidence | README rubric map, ADR set, `npm run verify` summary | Artifacts exist; no fabricated metrics; note coverage/axe status from the final gate |
| 2:50-3:00 | Close | Privacy and limits page | No account, no database, no stored scans; English-first with limited Hinglish; not legal or financial advice; app requires the server/network |

## Fictional inputs

KYC/OTP message:

```text
URGENT: Your bank KYC will expire today. Your account will be blocked.
Share the OTP sent to your phone and confirm at https://kyc-update.example/verify-now
```

Benign reminder:

```text
Hi, this is a reminder that our team meeting is tomorrow at 10:00 in the
usual room. No action is needed if you already added it to your calendar.
```

Reserved lookalike URL:

```text
https://secure-bank-login.example/account/verify
```

Blocked URL:

```text
http://127.0.0.1/
```

These are educational fixtures. The KYC input uses urgency, account threat, credential/OTP language, and a lookalike pattern. The benign input is a neutral reminder. The blocked URL must not be fetched.

## Storyboard and screenshots

The required screenshot checklist is in the design document. Capture these from the production build when recording:

1. Desktop and mobile idle Analyze.
2. Loading, validation error, and rate-limit error.
3. KYC high/critical result with evidence and actions.
4. Benign low result with "not a guarantee".
5. URL blocked and URL degraded.
6. AI used or fallback, clearly labeled.
7. Prevention center, library search/detail, quiz question/feedback/result, About/Privacy.
8. Keyboard focus visible.
9. 200% zoom/reflow and forced colors, if manually verified.

Do not include a screenshot of a real message, real account, real provider key, or a deployment URL before approval. If a screenshot is not captured, mark it as pending; do not fabricate one.

## Recording checklist

- [ ] Video is captioned/transcribed.
- [ ] Timestamps in this file match the recording.
- [ ] Every claim in the narration maps to an artifact in the README rubric map.
- [ ] No live phishing URL or real personal data appears.
- [ ] Network/LLM fallback is demonstrated or the deterministic-only path is stated.
- [ ] The recording states the scope: English-first, limited Hinglish, not a PWA, not offline, not a guarantee.
