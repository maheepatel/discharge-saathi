# Every file in the project

What each file does, who owns it, and what still has to be built. Owner: **A** = lead (`part-a`), **B** = teammate (`part-b`), **Shared** = change only after telling the other person (PRD §13.1). Status: ✅ done · 🟡 partly done · ⬜ to build.

## How to read this
1. Start with the docs in §1. Everyone reads [PRD.md](PRD.md).
2. A then reads [team/PART_A_LEAD.md](team/PART_A_LEAD.md); B reads [team/PART_B_TEAMMATE.md](team/PART_B_TEAMMATE.md).
3. Before touching a file, check its owner here.

---

## 1. Documents

| File | What it is | Owner |
|---|---|---|
| `README.md` | Front page: what it is, how to run it, links to the docs | Shared |
| `docs/PRD.md` | **Common, full product spec**: problem, users, features, diagrams, staff vs family identity, website, tech stack, APIs, work split, branches | Shared |
| `docs/team/PART_A_LEAD.md` | **Person A's brief**: tasks A1–A8, files, tests, git workflow | A |
| `docs/team/PART_B_TEAMMATE.md` | **Person B's brief**: tasks B1–B8, files, tests, git workflow | B |
| `docs/FILES.md` | This index | Shared |
| `docs/TESTING_PART_A.md` | Step-by-step manual tests for Part A + file list | A |
| `docs/GO_LIVE.md` | Steps to go real: Supabase, migrations, staff logins, WhatsApp Cloud API | Shared |
| `scripts/admin.mjs` | Create the real hospital + staff logins (run locally with the secret key) | A |
| `lib/db/hospital.ts` | The signed-in staff member's hospital (name, WhatsApp number) | A |
| `supabase/migrations/0004_hospital_contact.sql` | Hospital WhatsApp display number + city | Shared |
| `.githooks/pre-commit` | Blocks env files and key-shaped strings in commits | Shared |
| `docs/DEVLOG.md` | Development history, newest first; add an entry with every push | Shared |
| `docs/BUILD_MAP.md` | Original architecture, files and build order | Shared |
| `docs/SETUP.md` | Accounts and keys, step by step (Anthropic, Sarvam, Supabase, Meta, Vercel) | Shared |
| `docs/ENGINEERING.md` | How we write, test and review code | Shared |
| `docs/AI_PRACTICES.md` | Best practices for AI systems, agents, voice, memory, security and UI, mapped to our code | Shared |
| `docs/QA_CHECKLIST.md` | Bug, security and bottleneck checks for every file | Shared |
| `docs/THREAT_MODEL.md` | Risks T1–T15 and the control for each | Shared |
| `docs/DECISIONS.md` | Why things are the way they are (D1–D8) | Shared |
| `docs/SECURITY_REVIEW.md` | Review of the outside skill repos (reference only, never install) | Shared |
| `docs/vendor-notes/SARVAM.md` | Sarvam STT, TTS and Document AI (Vision) details | Shared |
| `LAUNCH.md` | Launch checklist, ticked as items are done | Shared |
| `docs/LEARNINGS.md` | ⬜ Bugs that took over 30 minutes: symptom, cause, fix | Shared |

## 2. Config and tooling

| File | What it is | Owner |
|---|---|---|
| `package.json`, `pnpm-lock.yaml` | Dependencies and scripts (`dev`, `build`, `verify`). Ask before adding packages. | Shared |
| `tsconfig.json` | TypeScript strict settings | Shared |
| `eslint.config.mjs` | Lint rules (no `any`, no `dangerouslySetInnerHTML`) | Shared |
| `.prettierrc`, `.editorconfig` | Formatting | Shared |
| `.gitattributes` | LF line endings everywhere (the hooks break with CRLF) | Shared |
| `.gitignore` | Keeps `.env*`, `.next`, `node_modules` and `.claude/` out of git | Shared |
| `.env.example` | Every environment variable, with no values | Shared |
| `next.config.ts` | Security headers and strict CSP | Shared |
| `postcss.config.mjs` | Tailwind v4 plugin | Shared |
| `vitest.config.ts` | Test runner config; aliases `server-only` to a stub | Shared |
| `proxy.ts` | Refreshes the Supabase session cookie (not authorization) | A |
| `.githooks/commit-msg` | Blocks AI co-author and "generated with" lines | Shared |
| `.github/workflows/ci.yml` | CI: lint, typecheck, test, audit, gitleaks, semgrep | Shared |
| `.github/dependabot.yml` | Dependency updates | Shared |
| `.github/pull_request_template.md` | PR checklist (verify, build, QA checklist, safety) | Shared |

## 3. App pages and routes (`app/`)

| File | What it is | Owner | Status |
|---|---|---|---|
| `app/layout.tsx` | Root layout: title, description, OG tags, viewport | Shared | ✅ |
| `app/globals.css` | Tailwind import + colour tokens | Shared | ✅ |
| `app/icon.svg` | Favicon | A | ✅ |
| `app/page.tsx` | Public home page (becomes the full public site in A6) | A | 🟡 |
| `app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx` | Branded 404 and error pages; never show error details | Shared | ✅ |
| `app/privacy/page.tsx`, `app/terms/page.tsx` | Legal stubs (DPDP consent, retention, grievance) | A | 🟡 |
| `app/components/site-footer.tsx`, `legal-page.tsx` | Footer links and the legal page layout | A | ✅ |
| `app/login/page.tsx`, `login-form.tsx`, `actions.ts` | Staff sign-in (demo button or email + password), sign-out | A | ✅ |
| `app/(staff)/layout.tsx` | Staff header + session guard for all staff pages | A | ✅ |
| `app/(staff)/dashboard/page.tsx` | Ward dashboard: flag counts + patients | A | 🟡 (flags in A4) |
| `app/(staff)/intake/page.tsx`, `intake-form.tsx` | New discharge: patient + dictate/paste or upload (photos shrunk in the browser) | A | ✅ |
| `app/components/ui.tsx`, `icons.tsx` | Shared UI kit: cards, chips, stat tiles, stepper, check-in dots, icons | Shared | ✅ |
| `app/(staff)/confirm/[patientId]/page.tsx` | Review draft (read-only today) | B | 🟡 (edit + approve in B1) |
| `app/(staff)/confirm/[patientId]/plan-editor.tsx` | ⬜ Editable fields | B | ⬜ B1 |
| `app/(staff)/card/[patientId]/page.tsx` | ⬜ Printable discharge card with QR | A | ⬜ A6 |
| `app/family/[patientId]/page.tsx`, `chat.tsx` | ⬜ Family web chat | B | ⬜ B4 |
| `app/start/[code]/page.tsx` | ⬜ Family start page → WhatsApp deep link | B | ⬜ B8 |
| `app/api/intake/dictation/route.ts` | Dictation → draft plan | A | ✅ |
| `app/api/intake/upload/route.ts` | File → (OCR) → draft | A | ✅ |

| `app/api/plans/[id]/approve/route.ts` | ⬜ Lock plan, build home plan | B | ⬜ B1 |
| `app/api/patients/[id]/join-code/route.ts` | ⬜ Issue a card code | B | ⬜ B8 |
| `app/api/checkins/[patientId]/trigger/route.ts` | Send a day-N check-in | A | ✅ |
| `app/api/flags/[id]/called/route.ts` | ⬜ Mark a flag handled | A | ⬜ A4 |
| `app/api/cron/escalate/route.ts` | ⬜ Escalate unhandled reds | A | ⬜ A5 |
| `app/api/family/[patientId]/message/route.ts` | ⬜ Web chat inbound | B | ⬜ B4 |
| `app/api/whatsapp/webhook/route.ts` | ⬜ Meta verify + inbound | B | ⬜ B7 |

## 4. Library code (`lib/`)

| File | What it is | Owner | Status |
|---|---|---|---|
| `lib/config/env.ts` | Validates every env var at startup; server-only | Shared | ✅ |
| `lib/config/constants.ts` | Model, limits, timings, Sarvam models and voices | Shared | ✅ |
| `lib/http/errors.ts` | `HttpError`, `withRoute` → `{ error, requestId }` | Shared | ✅ |
| `lib/http/parse-body.ts` | Strict, size-capped, streamed JSON body parsing | Shared | ✅ |
| `lib/http/rate-limit.ts` | Per-key rate limits (login, ai, upload, webhook) | Shared | ✅ |
| `lib/http/require-staff.ts` | Deny-by-default staff check for routes | Shared | ✅ |
| `lib/http/client-ip.ts` | Caller IP for rate limits | Shared | ✅ |
| `lib/auth/demo-session.ts` | Signed demo session tokens | A | ✅ |
| `lib/auth/session.ts` | Reads the staff session (demo or Supabase) | A | ✅ |
| `lib/auth/guard.ts` | `requireStaffPage()` for pages | A | ✅ |
| `lib/log.ts` | PHI-safe logging | Shared | ✅ |
| `lib/db/supabase-server.ts` | RLS client + admin client (server only) | Shared | ✅ |
| `lib/db/supabase-browser.ts` | Browser client with the publishable key | Shared | ✅ |
| `lib/db/types.ts` | Row types and schemas | Shared | ✅ |
| `lib/db/plans.ts` | `createDraft`, `getLatestPlan` | A | ✅ |
| `lib/db/queries.ts` | `listPatients`, `listOpenFlags` | A | 🟡 A4 |
| `lib/db/approve.ts` | ⬜ `approvePlan` | B | ⬜ B1 |
| `lib/demo/fixtures.ts` | Made-up hospital, staff and patients | Shared | ✅ |
| `lib/demo/store.ts` | In-memory demo data | Shared | ✅ (both add arrays) |
| `lib/demo/canned.ts` | ⬜ Recorded family replies | A | ⬜ A7 |
| `lib/ai/schemas.ts` | `PlanFieldsSchema`, `sanitizePlanFields`, intake schema | Shared | ✅ |
| `lib/ai/extract-plan.ts` | Document/dictation → PlanFields (Claude) | A | ✅ |
| `lib/ai/demo-extract.ts` | Keyword extractor for demo mode | A | ✅ |
| `lib/ai/openai.ts` | OpenAI structured outputs over fetch (default provider) | A | ✅ |
| `lib/ai/quota.ts` | Per-hospital daily AI cap | Shared | ✅ |
| `lib/ai/simplify-plan.ts` | ⬜ Home plan in hi/ta | B | ⬜ B2 |
| `lib/ai/check-home-plan.ts` | ⬜ No new medicines in the home plan | B | ⬜ B2 |
| `lib/ai/extract-answer.ts` | ⬜ Transcript → CheckinAnswers | B | ⬜ B5 |
| `lib/ai/classify-question.ts` | ⬜ Question → benefit intent / care / other | B | ⬜ B6 |
| `lib/intake/sanitize.ts` | `stripAadhaar`, `normalizeIndianPhone` | Shared | ✅ |
| `lib/intake/validate-upload.ts` | Magic bytes + size | A | ✅ |
| `lib/intake/read-upload.ts`, `notes.ts` | Picks DOCX / OCR / direct; failure notes for the nurse | A | ✅ |
| `lib/intake/parse-docx.ts` | DOCX → text | A | ✅ |
| `lib/intake/patient-details.ts` | Name, phone, language, discharge date from dictation (keyless) | A | ✅ |
| `lib/intake/parse-rows.ts` | CSV parser + discharge-list row validation | A | ✅ |
| `app/api/intake/excel/route.ts`, `app/(staff)/intake/excel-import.tsx` | Excel/CSV import + UI | A | ✅ |
| `lib/checkins/schedule.ts`, `lib/db/checkins.ts` | Which check-in is due; check-in rows | A | ✅ |
| `app/(staff)/card/[patientId]/{page,card-sheet}.tsx`, `app/api/patients/[id]/card/route.ts` | Printable discharge card with QR | A | ✅ |
| `lib/stubs/join-code.ts` | TEMPORARY join-code rules until B8 | A | 🟡 delete on merge |
| `lib/stubs/part-b.ts` | TEMPORARY `startCheckin` until part-b lands | A | 🟡 delete on merge |
| `app/(staff)/dashboard/checkin-button.tsx` | "Send day N" demo button | A | ✅ |
| `lib/ocr/sarvam-vision.ts` | Sarvam Document AI client (REST, 60 s cap) | A | ✅ |
| `lib/triage/rules-engine.ts`, `types.ts` | `triage()` and the rulebook schema: **the safety core** | Shared (tests required) | ✅ |
| `lib/triage/emergency.ts` | Emergency words → instant red | Shared | ✅ |
| `lib/benefits/lookup.ts` | Cited benefit answers | Shared | ✅ |
| `lib/speech/router.ts` | Picks Wispr or Sarvam for STT | B | ✅ |
| `lib/speech/stt.ts`, `tts.ts` | ⬜ Sarvam Saaras / Bulbul clients | B | ⬜ B2/B4 |
| `lib/channels/whatsapp-signature.ts` | Webhook HMAC check | B | ✅ |
| `lib/channels/types.ts`, `send.ts`, `web.ts`, `whatsapp.ts` | ⬜ Channel adapters; `sendToFamily`, `sendStaffAlert` | B | ⬜ B4/B7 |
| `lib/checkins/conversation.ts` | ⬜ `startCheckin`, `handleReply` | B | ⬜ B5 |
| `lib/identity/join-code.ts`, `resolve-sender.ts` | ⬜ Card codes, who is messaging | B | ⬜ B7/B8 |
| `lib/family/link-token.ts` | ⬜ Signed web chat links | B | ⬜ B4 |
| `lib/escalation.ts` | ⬜ Red not called in 2 h → alert | A | ⬜ A5 |
| `lib/text/normalize.ts` | Text normalising, phone masking | Shared | ✅ |

## 5. Content (reviewed by a clinician before real use)

| File | What it is | Owner | Status |
|---|---|---|---|
| `content/rules/c-section.json` | Surgeon-signed triage rules (currently DEMO) | Shared | ✅ |
| `content/benefits/benefits.json` | 10 cited PM-JAY / insurance answers, hi + ta | B | ✅ |
| `content/templates/c-section.json` | ⬜ Home plan sentences, check-in questions, holding messages, start-page text | B | ⬜ B2 |
| `content/synonyms/symptoms.json`, `medicines.json` | ⬜ bukhaar = fever; medicine aliases | B | ⬜ B2/B5 |

## 6. Database (`supabase/`)

| File | What it is | Owner | Status |
|---|---|---|---|
| `supabase/migrations/0001_init.sql` | Tables, RLS, private storage bucket | Shared | ✅ |
| `supabase/migrations/0002_identity_and_whatsapp.sql` | Contacts, join codes, unmatched senders, hospital WhatsApp number, staff alert phone, audit insert policy | Shared | 🟡 written, **not yet run** |
| `supabase/migrations/0003_more_languages.sql` | Kannada + English allowed on patients | Shared | 🟡 not yet run |
| `supabase/seed.sql` | Made-up hospital and patients | Shared | ✅ |

## 7. Tests (`tests/`)

| File | Covers | Owner |
|---|---|---|
| `tests/unit/rules-engine.test.ts`, `emergency.test.ts`, `benefits.test.ts` | Safety core | Shared |
| `tests/unit/http.test.ts` | Body parsing, errors, rate limit, client IP | Shared |
| `tests/unit/require-staff.test.ts`, `demo-session.test.ts` | Auth, deny by default | A |
| `tests/unit/log.test.ts` | PHI redaction | Shared |
| `tests/unit/plan-schema.test.ts` | Plan schema, Aadhaar strip, phones, quota, demo extractor | A |
| `tests/unit/text-and-router.test.ts`, `whatsapp-signature.test.ts` | Text helpers, STT routing, HMAC | B |
| `tests/stubs/server-only.ts` | Lets tests import server modules | Shared |
| `tests/unit/upload.test.ts`, `sarvam-vision.test.ts`, `read-upload.test.ts` | Upload checks, OCR client, read paths | A |
| `tests/unit/excel.test.ts`, `escalation.test.ts`, `flags.test.ts` | ⬜ | A |
| `tests/unit/approve.test.ts`, `conversation.test.ts`, `identity.test.ts`, `link-token.test.ts`, `home-plan.test.ts` | ⬜ | B |
| `tests/eval/triage-eval.ts` | ⬜ 40 replies, ≥ 90% | A |
| `tests/e2e/demo-flow.spec.ts` | ⬜ Playwright demo path | A |
