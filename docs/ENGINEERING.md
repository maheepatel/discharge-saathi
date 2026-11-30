# Engineering standards

How we write, review and ship code in this repo. Short on purpose: every rule here is one we actually check.

## Principles

1. **The model never makes a safety decision.** Claude turns words into fields and the approved plan into simple speech. Plain, tested TypeScript decides red, amber or green, and benefit answers come from a cited table.
2. **Nothing reaches a family before a nurse approves.** This is enforced in code (the send path checks `plans.approved_at`), not by convention.
3. **Every input from outside is untrusted.** HTTP bodies, webhook payloads, uploaded files, Excel rows, transcripts and model output are all validated with Zod `.strict()` schemas before use.
4. **Secrets live on the server.** No key gets a `NEXT_PUBLIC_` prefix. All calls to Anthropic, Sarvam, Wispr and WhatsApp go through server routes.
5. **Fail safe, never silent.** A failed AI, speech or WhatsApp call sends the family a safe holding message and raises an amber flag for the nurse.
6. **Least data.** We store only what the plan and the check-ins need. No Aadhaar numbers, ever. Audio and photos are deleted after 30 days.

## Workflow

- **Plan before code.** Each feature starts with a short note in the pull request: what it does, what it touches, how we'll test it.
- **Tests first for safety code.** Write the failing test, then the fix, for `lib/triage`, `lib/benefits` and anything that sends a message.
- **Small pull requests.** One build step per PR. `main` is protected: a PR, one review from the other person, green CI.
- **Verify before saying done.** Run `pnpm verify` (lint, typecheck, tests) locally, and click through the change in the browser before asking for review.
- **Debug systematically.** Reproduce the bug, find the root cause, write a test that fails, then fix it. No guess-and-check commits.
- **Write down what we learn.** A bug that took more than 30 minutes gets a short entry in `docs/LEARNINGS.md`: the symptom, the cause and the fix.

## Commits and authorship

- Conventional Commits: `feat:`, `fix:`, `docs:`, `test:`, `chore:`, `refactor:`.
- Commits are authored by the two of us, using our own `git config` identity.
- **No `Co-Authored-By` lines for AI tools and no "generated with" footers.** Do not install AI bots as GitHub apps on this repo.

## Code style

- TypeScript `strict`, `noUncheckedIndexedAccess`, no `any`. Prefer `unknown` plus a Zod parse.
- Pure functions for logic (rules engine, benefits lookup, number read-back) so they test without mocks.
- Route handlers stay thin: parse the input, check auth, call `lib/`, return. No business logic in `app/`.
- One config constant per model name, timeout and limit (`lib/config/constants.ts`).
- User-facing text for families lives in `content/`, never inline in code, so it can be reviewed and translated.

## Data flow rules

- **Webhook in:** verify the `X-Hub-Signature-256` HMAC over the raw body, answer `200` fast, deduplicate on `message.id`, then process.
- **Audio:** download it from Meta with the server token, store it in the private bucket under a random path, and transcribe it. Never log the transcript with the phone number in the same line.
- **Logs:** carry a `requestId`. Phone numbers are masked (`+91******3210`), and OTP-like digit runs are redacted.
- **Model calls:** `max_tokens` on every call, a per-hospital daily quota, a timeout, and output validated against the schema. A refusal or invalid output becomes an amber flag, never a guess.

## Dependencies

- Add a dependency only when it saves real work. Check its weekly downloads, last release and open security advisories first.
- Pin with the lockfile. CI runs `pnpm audit --prod` and fails on high-severity advisories.
- We send PDFs and images straight to Claude, so we don't need a PDF parser.
