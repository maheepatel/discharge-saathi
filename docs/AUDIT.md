# Discharge-Saathi: independent audit

Date: 10 Dec 2026. Branch `part-a` at `ae85f88`. Read-only review of app/, lib/, supabase/migrations/, content/, scripts/, proxy.ts, next.config.ts, vercel.json, Dockerfile, .github/, .githooks/, package.json and tests/. Nothing was run against real services. `.env.local` was not opened, so findings that depend on env values are marked "conditional".

Areas another engineer is changing right now (card/approve/confirm, dictation speed, WhatsApp inbound queueing and dedupe, Wispr Flow) were audited in their current state. Findings there may already be in progress.

---

## 1. Executive summary: top 10 actions, ranked by impact

1. **Take the public admin login off the real database (Critical, security).** The live login page is prefilled with an admin account that is a real staff account on the real Supabase project (`lib/demo/logins.ts:4-8`, `app/login/login-form.tsx:13-14`). Anyone can see patients, approve plans, print cards and send real WhatsApp messages. Run the judge demo on a separate deployment with `DEMO_MODE=true`, delete or disable these Supabase users, remove the passwords from source.
2. **Alert the ward the moment a red flag is created, from the server (Critical, safety).** Today red flags escalate only if a staff member has the dashboard open (`app/(staff)/dashboard/live.tsx:9-21`), and only after 2 hours. The family is told "the nurse will call within 2 hours" (`lib/agent/messages.ts:34`). Send an SMS/WhatsApp to the on-call phone on creation, and run the escalation sweep from a scheduler, not a browser tab.
3. **Build approved WhatsApp utility templates before relying on the daily job (Critical, core feature).** The cron is ON (`vercel.json:2`), but free-form messages fail outside the 24-hour window (`lib/channels/whatsapp.ts:6-7`). Day 3/7/14 check-ins and daily medicine reminders to quiet families fail silently, yet the check-in row is written first (`app/api/cron/checkins/route.ts:89-90`) so it is never retried, and TTS is paid for anyway. HANDOVER still says the cron is off (`docs/HANDOVER.md:19`).
4. **Stop trusting the staff-typed phone number as the family's identity (High, privacy).** `findPatient` matches `patients.phone_e164` directly (`lib/agent/whatsapp-agent.ts:56-63`) and `recipients()` always includes it without opt-in (`lib/agent/whatsapp-agent.ts:186`). One typo at intake sends a stranger daily medicine lists and lets them pull the full SUMMARY. Require START (opt-in row) for every phone, including the patient's own.
5. **Make inbound processing durable (High, reliability).** The webhook returns 200, then works in `after()` and swallows errors (`app/api/whatsapp/webhook/route.ts:52-62`). Dedupe is an in-memory Set per instance (`lib/agent/whatsapp-agent.ts:35-36, 266-268`). Persist each inbound message (the unused `messages.external_id unique` already exists, `0001_init.sql:89`), then process from a queue with retries.
6. **Re-design the cron as fan-out (High, scale).** One sequential loop over up to 500 patients with TTS, uploads and sends per patient, no `maxDuration`, on Hobby's 300 s cap. It will time out at roughly 40 to 60 active patients (estimate), starving the oldest. Enqueue one job per patient and process in parallel batches.
7. **Use a dedicated, required join-code pepper (High, reliability, conditional).** The pepper is `DEMO_SESSION_SECRET` or a random per-process value (`lib/stubs/part-b.ts:43-47`). If that variable is unset in production, a card code issued on one instance fails on another, and rotating the demo secret silently kills every printed card.
8. **Close follow-ups automatically (High, cost and consent).** No code ever sets a patient to `closed`. Medicines with `days: null` remind forever (`lib/agent/reminders.ts:42`). Close at day 14 plus the longest course, and add the "End follow-up" button.
9. **Cut repeat TTS and WhatsApp spend (cost).** Cache voice notes of fixed templates per language and reuse the WhatsApp media id, generate TTS once per recipient group not per phone (`lib/agent/whatsapp-agent.ts:244-246`), voice the medicine list only when it changes, translate and voice SUMMARY once. Estimated cut: about ₹26 to ₹13-15 per patient (section 5).
10. **Get the basics of a health-data launch in place (High, compliance and ops).** Supabase Pro with backups (Free has none and pauses), error tracking and alerting (Hobby keeps runtime logs 1 hour), a consent record (the `consents` table is never written), a retention job (the `lib/retention.ts` named in `0002_identity_and_whatsapp.sql:65` does not exist), Kannada emergency words (`lib/triage/emergency.ts:5`), and signed rulebooks.

---

## 2. Scorecard

| Area | Score (1-5) | One line |
|---|---|---|
| Architecture | 2.5 | Clean module split and "code decides, model fills" design; but in-memory state, no queue, browser-driven escalation and a monolithic cron. |
| Security | 2.5 | Strong basics (signature check, strict Zod, capped bodies, redacted logs); one Critical (public admin login) and identity/consent gaps. |
| Scalability | 2 | Fine for a demo; cron and dashboard polling break around one busy ward. |
| Reliability and observability | 2 | Good fallbacks for Sarvam/OpenAI outages; no durable retries, no error tracking, no backups, manual migrations. |
| Cost | 3 | Cheap per patient already (about ₹26); clear 40-50% cuts available. |
| Product and UX | 3.5 | Thoughtful staff and family flows; a few promises the system does not yet keep (2-hour call, "voids the old code"). |
| Testing | 3 | 335 unit tests per HANDOVER and good pure-logic coverage; no tests for the webhook/agent/cron flows, no E2E, coverage not enforced in CI. |

---

## 3. Findings by area

Severity: Critical / High / Medium / Low. Each has file:line, scenario, fix.

### 3.1 Architecture

**A1. Critical. Red-flag escalation runs only while a dashboard tab is open.**
- Where: `app/(staff)/dashboard/live.tsx:9-21` (POST `/api/escalation/run` every 30 s from the browser), `app/api/escalation/run/route.ts:6-13`, `lib/flags/flags.ts:105-129`. `createFlag` (`lib/flags/flags.ts:16`) notifies nobody.
- Scenario: a family reports heavy bleeding at 23:00. A red flag is created. No nurse has the dashboard open, so nothing is sent, ever. The family was told a nurse would call within 2 hours (`lib/agent/messages.ts:34`).
- Fix: on red creation, send an immediate alert to the ward phone and on-call staff (`staff.receives_escalations` already exists, `0002_identity_and_whatsapp.sql:24`). Run the 2-hour re-escalation from a server scheduler (Vercel Pro cron every 5 min, or Supabase `pg_cron` + `pg_net` calling a secret-protected endpoint). Keep the browser sweep only as a backup.

**A2. Critical. Proactive messages break outside the 24-hour window, and the cron is on.**
- Where: `vercel.json:2` (cron on), `lib/channels/whatsapp.ts:6-7` (known limit, no templates), `app/api/cron/checkins/route.ts:89-96`, `docs/HANDOVER.md:19` (says off).
- Scenario: day 3. The family last wrote on day 1. Meta rejects every free-form text and audio. `sendText` logs `wa_send_failed` and returns false. The `checkins` row for day 3 is already inserted, so the day is marked sent on the dashboard dots and never retried. Sarvam TTS was already paid for. Same for every daily medicine reminder.
- Fix: register utility templates per language (check-in invite, medicine reminder, visit reminder). Send the template first; send the voice note only after the family replies (that opens the window). Insert the check-in row as `pending`, mark it `sent` only on success, and record delivery from Meta status webhooks. Note: templates cannot carry an audio header, so voice must follow a reply.

**A3. High. Inbound WhatsApp is not durable or idempotent across instances.** (In flux: queueing and dedupe.)
- Where: `app/api/whatsapp/webhook/route.ts:52-62` (200 first, work in `after()`, errors only logged), `lib/agent/whatsapp-agent.ts:35-36, 266-268` (in-memory `seen` Set, cleared at 5,000).
- Scenario 1: OpenAI times out for 60 s, then Sarvam TTS for 90 s; the function is killed or throws. The family's answer is lost and Meta will not retry because it got 200.
- Scenario 2: Meta delivers the same message twice and the two copies land on different instances. Both run STT, LLM and TTS, both reply, and the check-in advances twice.
- Fix: in the webhook, insert each message into a table keyed by `wamid` (`messages.external_id` is already unique, `0001_init.sql:89`; store no text if you prefer, or encrypt it). `on conflict do nothing` is the dedupe. Process from a queue (Supabase Queues/pgmq, Upstash QStash or Vercel Queues) with retries and a dead-letter table. Serialize per phone so two quick replies cannot race.

**A4. High. The daily cron is one long sequential loop.**
- Where: `app/api/cron/checkins/route.ts:47-54` (all hospitals, newest 500), `:85-101` (sequential loop), no `export const maxDuration`. Per patient it calls `recipients` (`lib/agent/whatsapp-agent.ts:174`), `latestPlan` again although plans were already loaded (`:87-95` vs cron `:51`), `saveConvo`, TTS (up to 90 s timeout, `lib/speech/sarvam.ts:63`), media upload and 2-3 sends per phone.
- Scenario: about 5 s of wall time per patient with a reminder. Vercel Hobby functions stop at 300 s (source below). Around 60 patients the run dies part-way. Patients late in the list (the oldest) get nothing, and there is no checkpoint.
- Fix: the cron only selects due work and enqueues one job per patient (or per 20 patients). Workers run in parallel with a concurrency cap for Sarvam and Meta rate limits. Select per hospital so one hospital cannot starve another. Reuse the plan already loaded.

**A5. High. Follow-ups never end.**
- Where: no code sets `status = 'closed'` (grep of app/ and lib/); cron selects `approved`/`onboarded` forever (`app/api/cron/checkins/route.ts:52`); medicines with unknown length remind forever (`lib/agent/reminders.ts:42`).
- Scenario: a patient discharged with "paracetamol SOS" gets a voice and text reminder every morning for months. Cost grows linearly with history, and the 500-row cap starts dropping new patients.
- Fix: auto-close at max(day 14, longest course) unless an open flag exists. Add an "End follow-up" button. Cap `days: null` reminders at 7 days.

**A6. Medium. A database error looks like an unknown sender.**
- Where: `lib/agent/whatsapp-agent.ts:54-64` (errors from both queries ignored), `:300-304`.
- Scenario: Supabase has a 5-minute outage. Every family who writes is told "this number is not linked, get a discharge card".
- Fix: check `error` on both queries. On error, do not reply; let the queued job retry.

**A7. Medium. A failed flag insert suppresses the red reply.**
- Where: `lib/agent/whatsapp-agent.ts:378-389` (`completeOpenCheckin`, then `createFlag` which throws on error, then `reply`).
- Scenario: the flag insert fails. `handleInbound` throws, the webhook logs it, and the family never receives the "call 108" message.
- Fix: send the red reply first (or in `finally`), then write the flag with retry.

**A8. Medium. Check-in state can be lost or diverge.**
- Where: `lib/agent/convo-store.ts:23, 33, 66` (falls back to process memory when table 0006 is missing); `docs/HANDOVER.md:20` (0006 not yet run); read-modify-write in `lib/agent/whatsapp-agent.ts:357-376` with no lock.
- Scenario: two instances serve two quick replies from one family; each reads the same state and the later write wins. Or, without 0006, a cold start forgets a half-done check-in.
- Fix: run 0006 now. Serialize per patient (queue key or `pg_advisory_xact_lock`).

**A9. Medium. Not ready for more than one hospital.**
- Where: one number from env (`app/api/whatsapp/webhook/route.ts:46`, `lib/channels/whatsapp.ts:31, 47`) although the schema has `hospitals.whatsapp_phone_number_id` (`0002_identity_and_whatsapp.sql:18`) and its comment says it picks the hospital (`:11`); phone lookup spans every hospital (`lib/agent/whatsapp-agent.ts:54-63`); one hospital per staff user (`0001_init.sql:19-20`, primary key `user_id`); AI quota per process (`lib/ai/quota.ts:2`).
- Fix: resolve the hospital from `metadata.phone_number_id`, scope every family lookup to it, store per-hospital tokens in a secrets table or vault, add a staff-hospital membership table.

**A10. Low. Every plan records the C-section rulebook version.**
- Where: `lib/db/plans.ts:3, 74, 165`.
- Scenario: an audit asks which rules triaged a dengue patient; the row says `c-section` version.
- Fix: store the care type and its rulebook version at approval.

**A11. Low. Approval is two non-atomic writes.**
- Where: `lib/db/approve.ts:40-44` (plan update, then patient status update with the error ignored).
- Fix: one `security definer` RPC in a transaction.

**Behaviour when a provider is down (from the code):**

| Down | What happens | Verdict |
|---|---|---|
| OpenAI | Intake returns an empty draft marked for review (`lib/ai/extract-plan.ts:151-155`). Check-in answers become `{}` (`lib/agent/whatsapp-agent.ts:126-129`), so the family is re-asked, then gets amber "unanswered". Emergency words still go red. | Safe. |
| Sarvam | TTS null → text only (`say`, `:134-147`). STT null → "please type". Translate null → English summary. OCR → model reads file. | Good. |
| Meta | Sends return false. Red reply falls back to SMS (`:145`). Everything else is lost; cron rows already written. | Weak. |
| Supabase | Families told they are unknown (A6). Dashboard errors. | Weak. |
| Twilio | SMS only logs (`lib/channels/sms.ts:16-19`). | Acceptable only with A1 fixed. |

### 3.2 Security

**S1. Critical. Public admin credentials on the real database.**
- Where: `lib/demo/logins.ts:4-8` (comment says these are real staff accounts on the live site; admin role), `app/login/login-form.tsx:13-14` (prefilled), README and HANDOVER list them.
- Exploit: open the live site, press Sign in. You are admin of "Sunrise Multi-Speciality Hospital". You can read names and phones, approve plans, issue join codes, press "Send day N" which sends real WhatsApp messages to the owner's phone and spends money, and read `/status`. If any real patient is ever added, this is a reportable personal-data breach under the DPDP Act.
- Fix: separate demo deployment with `DEMO_MODE=true` (the in-memory store already exists). Delete or ban both users in Supabase Auth. Remove passwords from source and git history if the repo is public. Add MFA for real staff.

**S2. High. Staff-typed phone number is trusted without opt-in.**
- Where: `lib/agent/whatsapp-agent.ts:56-63` (matches `patients.phone_e164`), `:186` (always a recipient), SUMMARY at `:349-351`.
- Exploit: intake mishears one digit. The owner of that number receives the daily medicine list and can send "summary" to hear the diagnosis and plan. Also breaks Meta's opt-in rule for business-initiated messages.
- Fix: only phones with a `patient_contacts` row and `whatsapp_opt_in_at` set can receive or query. Make the patient scan the card too (or confirm with a one-time code sent to the typed number).

**S3. High (conditional). Join-code pepper tied to the demo secret, random fallback.**
- Where: `lib/stubs/part-b.ts:43-47`; env makes it optional (`lib/config/env.ts:64`).
- Scenario: `DEMO_SESSION_SECRET` unset on Vercel. Card printed on instance A; family sends START, served by instance B with a different random pepper; "code not working".
- Fix: new `JOIN_CODE_PEPPER`, required when `DEMO_MODE=false` in the env schema. Never derive it from another secret.

**S4. Medium. Reissuing a card does not void the old code.**
- Where: `lib/stubs/part-b.ts:51-68` (real mode only inserts; voiding exists only in demo mode) vs the button "New code (voids the old one)" in `app/(staff)/card/[patientId]/card-sheet.tsx:49`. (In flux: card flow.)
- Exploit: a lost card stays valid for 14 days; whoever finds it can link their phone and read the plan.
- Fix: before insert, `update join_codes set expires_at = now() where patient_id = $1 and used_at is null`.
- Status: an uncommitted change in the working tree (seen at the end of this audit) adds exactly this void step with the admin client. Check its error result and add a test before closing this finding.

**S5. Medium. RLS lets staff bypass API rules through the Data API.**
- Where: `0001_init.sql:154-157` (`patients` for all), `:164-166` (`plans` for all), `:178-180` (`flags` update any column if `called_by = auth.uid()`), `0005_api_grants.sql:15, 21` (insert/update on all tables).
- Exploit: a signed-in nurse uses the publishable key and her JWT with PostgREST to edit an approved plan's medicines, set `approved_by` to a doctor, or downgrade a red flag to amber. The API's "approved plans are locked" rule (`lib/db/edit-plan.ts:65`) is not enforced in the database.
- Fix: `revoke update on plans, flags from authenticated`; `grant update (called_at, called_by) on flags to authenticated`; a trigger that rejects updates to approved plans; approvals and edits through `security definer` RPCs that write the audit row in the same transaction.

**S6. Medium. Join-code redemption is not atomic and does not count attempts.**
- Where: `lib/stubs/part-b.ts:92-99` (select, then update whose result is not checked; `attempts` read and never used; upsert error ignored).
- Exploit: two phones send the same code at once; both get linked.
- Fix: one `update ... where code_hash = $1 and used_at is null and expires_at > now() returning patient_id`. Add a per-phone START rate limit.

**S7. Medium. Cost abuse from a linked phone; in-memory limits.**
- Where: answer extraction bypasses the AI quota (`lib/agent/whatsapp-agent.ts:109-131`); quota and rate limits are per process (`lib/ai/quota.ts:1-3`, `lib/http/rate-limit.ts:3-5`); webhook limit is per Meta IP (`app/api/whatsapp/webhook/route.ts:27`).
- Exploit: a linked phone sends 2,000 voice notes. Each one costs STT, an LLM call and TTS.
- Fix: per-phone limit stored in Postgres or Upstash (for example 30 inbound per hour), a daily spend cap per hospital in the database, and OpenAI/Sarvam project budget limits.

**S8. Medium. DPDP Act 2023 gaps for health data.**
- No consent record: `consents` table (`0001_init.sql:58`) is never written (grep). Opt-in time is stored only for START contacts.
- No retention: `0002_identity_and_whatsapp.sql:65` refers to `lib/retention.ts`, which does not exist. `plans.raw_text` and flag transcript excerpts are kept forever.
- Cross-border processing: dictation, documents and replies go to OpenAI (US) and Sarvam. `store: false` is set (`lib/ai/openai.ts:84`), which is good, but there is no documented processor agreement or zero-data-retention setting.
- No notice at onboarding: the START reply (`lib/agent/whatsapp-agent.ts:281`) does not say what is collected or how to withdraw, beyond STOP.
- Fix: write a consent row at START with notice version; a nightly retention job (raw text 90 days after close, unmatched senders 30 days); processor agreements and a data map; a "delete my data" path for families; a breach runbook (72-hour reporting under the DPDP Rules).

**S9. Medium. CSP allows inline scripts.**
- Where: `next.config.ts:9`.
- Fix: nonce-based CSP set in `proxy.ts`, drop `'unsafe-inline'` for scripts.

**S10. Low. Media download hardening.**
- Where: `lib/channels/whatsapp.ts:69-81`. Host allow-list is good. Protocol is not checked, redirects are followed, and MIME is not checked before STT.
- Fix: require `https:`, `redirect: "error"`, accept only `audio/*`.

**S11. Low. Webhook accepts messages with no `metadata`.**
- Where: `app/api/whatsapp/webhook/route.ts:46` (filters only when metadata exists).
- Fix: skip when `metadata` is missing.

**S12. Low. Paths pre-opened for features that do not exist.**
- Where: `lib/auth/route-access.ts:9, 13, 23` (`/start/`, `/api/family/`, `/family/` bypass the login check).
- Scenario: someone later adds `/api/family/export` and forgets its own check; it is public.
- Fix: remove until the routes exist.

**S13. Low. `/status` makes paid calls on every view and is open to every role.**
- Where: `lib/status/checks.ts:64-70` (Sarvam TTS each load), `app/(staff)/status/page.tsx:12`.
- Fix: admin only, cache results for 60 s.

**S14. Low. Supply chain.**
- Where: `.github/workflows/ci.yml:23-24` (actions on tags, TODO to pin), `:37` (`pnpm audit` fails only on high). Dependabot covers npm and actions (`.github/dependabot.yml`). Gitleaks and Semgrep run. Caret ranges in `package.json` are fine with the frozen lockfile.
- Fix: pin actions to SHAs; enable GitHub secret scanning push protection.

**S15. Low. STOP works only for typed text.**
- Where: `lib/agent/whatsapp-agent.ts:293`. A voice "band karo" is not an opt-out.
- Fix: run `wantsStop` on the transcript too.

### 3.3 Scalability

What breaks, by stage:

| Stage | What breaks first |
|---|---|
| 1 hospital, 100 active patients | Cron times out around 40-60 patients (A4). Dashboard polling uses Hobby's 4 CPU-hours (below). WhatsApp free tier (1,000 service messages per number per month) runs out at about 15 patients. Supabase Free pauses after a week idle and has no backups. |
| 10 hospitals, 5,000 patients | One WhatsApp number for all (A9) hits messaging-limit tiers and a single quality rating. Cron cap of 500 rows drops patients (`app/api/cron/checkins/route.ts:54`). Dashboard shows only the 200 newest patients (`lib/db/queries.ts:23`). In-memory dedupe, limits, quota and conversation fallback behave differently per instance. |
| 100 hospitals, 100,000 patients | Needs per-hospital numbers or a BSP, a real queue, partitioned or archived history, RLS tuned, on-call and audit tooling. |

**P1. High. Dashboard polling cost.**
- Where: `app/(staff)/dashboard/live.tsx:13-21` (`router.refresh()` every 5 s while visible). Each refresh runs `proxy.ts:39` `getUser()` (a Supabase Auth call), `readStaffSession` (another `getUser` plus a staff query), `listPatients`, `listOpenFlagViews`, `sentCheckinDays`.
- Impact: one tab open 10 hours a day is about 7,200 renders a day, about 216,000 a month. Four tabs reach Hobby's 1M invocations; at about 50 ms CPU each, one tab uses about 3 of Hobby's 4 CPU-hours a month (estimate).
- Fix: refresh every 30 s, or subscribe to Supabase Realtime on `flags` and refresh only on change. Cache the staff row in the session.

**P2. Medium. Missing indexes.**
- `patients(phone_e164)`: every inbound message filters on it across all hospitals (`lib/agent/whatsapp-agent.ts:59`). Only `(hospital_id, discharge_date)` exists (`0001_init.sql:56`).
- `patients(status, created_at)`: the cron query (`app/api/cron/checkins/route.ts:52-53`).
- `flags(patient_id)`: every flags RLS check joins on it (`0001_init.sql:174-180`); only `(level, created_at) where called_at is null` exists (`:123`).
- `audit_log(hospital_id, at)`.
- Fix: add these four in migration 0007.

**P3. Medium. RLS function called per row.**
- Where: `0001_init.sql:154-183` call `public.current_hospital_id()` inside `exists(...)`.
- Fix: write `(select public.current_hospital_id())` so Postgres evaluates it once per query (Supabase's documented RLS performance advice).

**P4. Medium. N+1 in the cron.** About 4-6 sequential queries per patient (A4). Batch-load contacts and plans for all due patients in two queries.

**P5. Medium. Silent truncation.** `sentCheckinDays` caps at 1,000 rows (`lib/db/checkins.ts:39`); flags list caps at 200 (`lib/flags/flags.ts:66`). Add pagination or counts.

**P6. WhatsApp rules to plan for.** Business-initiated messages need opted-in users and approved templates; free-form only inside 24 hours of the user's last message; numbers start at a low business-initiated messaging tier and rise with volume and quality. Low-quality ratings (from users blocking a chatty bot) can restrict the number. Daily medicine plus check-in messages to every family raise block risk: merge them into one message per day.

### 3.4 Reliability and observability

**R1. High. No error tracking or alerting.** Logs are JSON lines to the console (`lib/log.ts:64-73`); info is written with `console.warn` (`:66`). Vercel Hobby keeps runtime logs for 1 hour (source below). The cron's catch logs no error name (`app/api/cron/checkins/route.ts:97-99`). Fix: Sentry (or similar) with PHI scrubbing reusing `redact()`; a log drain (Pro) to a store with 30-day retention; alerts on `cron_daily` missing, `wa_send_failed` rate, `stt_failed`, and any red flag older than 30 minutes not called.

**R2. High. Backups.** Supabase Free has no automatic backups and pauses after 1 week idle (source below). Fix: Pro plan before any real patient; test a restore; consider PITR once live.

**R3. Medium. Migrations are pasted by hand.** No migration history table; HANDOVER says 0006 is not applied (`docs/HANDOVER.md:20`); the code silently falls back to memory (`lib/agent/convo-store.ts:31-34`). Fix: Supabase CLI migrations in CI with a staging project; fail startup (or `/status`) when the schema version is behind.

**R4. Medium. Testing gaps.** 335 unit tests (per HANDOVER) cover pure logic well: triage, schedule, signature, redaction, parsing. Missing: `handleInbound` end to end with fakes (START, STOP, LANGUAGE, SUMMARY, check-in to flag), the webhook route, the cron route, `convo-store`, `redeemJoinCode`, RLS policy tests (pgTAP), and browser E2E for intake to approve to card. Coverage thresholds exist (`vitest.config.ts:26`) but CI runs `pnpm test` without coverage (`.github/workflows/ci.yml:35`), so they are not enforced. Fix: fake-provider integration tests for the agent; pgTAP for RLS; Playwright for the staff flow (needs owner OK for the package).

**R5. Low. Docs drift.** HANDOVER says the cron is off and lists 335 tests and an older last commit (`docs/HANDOVER.md:19-21`) while `vercel.json:2` turns it on. During a live demo this means real 09:00 IST messages.

### 3.5 Product and UX

**U1. High. The 2-hour call promise is not backed by the system** (A1). Until fixed, change the red template to "call 108 now, and call the ward at <number>", which is true today.

**U2. Medium. One re-ask, one question.** After the first reply, only `turn.missing[0]` is asked (`lib/agent/whatsapp-agent.ts:371-372`); on the next reply `finalAttempt` is true (`lib/agent/checkin-agent.ts:57`), so every other missing field becomes amber "UNANSWERED". Expect many ambers and nurse fatigue. Fix: re-ask all missing questions in one message, numbered.

**U3. Medium. No Kannada emergency words.** `lib/triage/emergency.ts:5, 8-47` cover Hindi, Tamil and English only, while Kannada is a supported language. Fix: add Kannada phrases (script and Latin) reviewed by a native speaker, plus a test.

**U4. Medium. Hands-free submit can fire early.** (In flux: dictation.) `VOICE_SUBMIT` ends on "done" or "bas" (`app/(staff)/intake/intake-form.tsx:26`). "Dressing change done" at the end of a sentence submits a half plan. Fix: require a two-word phrase ("create draft", "bas ho gaya") or a short pause plus confirmation.

**U5. Medium. Dashboard says a check-in was sent when it failed.** Dots come from `checkins` rows (A2). Show "sent / delivered / failed" from Meta status webhooks.

**U6. Low. Card copy.** "New code (voids the old one)" is false in real mode (S4).

**U7. Low. Rulebooks and translations are drafts.** Every rulebook except C-section is DRAFT, C-section is DEMO-signed (`content/rules/*.json:4`). The review page shows a chip, which is right; block approval for real hospitals until signed.

**U8. Live-demo risks.** Prefilled admin login on real data (S1). Cron sends real 09:00 messages (A2). `/status` costs a TTS call per view (S13). A judge pressing "Send day N" messages the owner's phone. Use the demo deployment.

---

## 4. Cost model

### 4.1 Prices used (checked 10 Dec 2026)

| Item | Price | Source |
|---|---|---|
| OpenAI gpt-5-mini | $0.25 / 1M input, $0.025 cached input, $2.00 / 1M output | https://developers.openai.com/api/docs/pricing (10 Dec 2026) |
| OpenAI gpt-5-nano | $0.05 / $0.005 / $0.40 per 1M | same |
| Sarvam Bulbul v4 Flash TTS | ₹20 per 10K characters (pay as you go) | https://www.sarvam.ai/api-pricing (10 Dec 2026) |
| Sarvam speech to text | ₹29.40 per hour (page does not name Saaras by model) | same |
| Sarvam Translate | ₹20 per 10K characters (page does not name sarvam-translate:v1) | same |
| Sarvam Document AI Parse | ₹0.50 per page | same |
| WhatsApp India utility template | ₹0.115 per delivered message (reported by press; Meta's own rate card could not be read) | https://www.goodreturns.in/news/whatsapp-business-new-rules-from-october-1-service-messages-to-become-chargeable-check-india-rates-1538179.html , https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1 (10 Dec 2026). Partly unverified. |
| WhatsApp service (free-form) messages | From 1 Oct 2026: first 1,000 per business number per month free, then charged per message at published rates (assumed ₹0.115, same as utility; unverified) | https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing.md (10 Dec 2026) |
| Twilio SMS to India | $0.0832 per segment | https://www.twilio.com/en-us/sms/pricing/in (10 Dec 2026) |
| Vercel Hobby | $0; 1M invocations, 4 active CPU-hours, 300 s max duration, cron once a day (±59 min), runtime logs 1 hour | https://vercel.com/docs/plans/hobby , https://vercel.com/docs/functions/limitations , https://vercel.com/docs/cron-jobs/usage-and-pricing (10 Dec 2026) |
| Vercel Pro | $20 per seat/month; $0.60 per 1M invocations, $0.128 per CPU-hour; 800 s max; per-minute cron | https://vercel.com/pricing , docs above (10 Dec 2026) |
| Supabase Free / Pro | Free: 500 MB, pauses after 1 week idle, no backups. Pro: $25/month, 8 GB, daily backups 7 days, PITR add-on | https://supabase.com/pricing (10 Dec 2026) |

Assumption: $1 = ₹88 (not verified). Vercel's Hobby plan has historically been limited to non-commercial use under its fair-use policy; not re-verified in this pass. Plan for Pro before a paying hospital.

### 4.2 Calls per patient, counted from the code

Base case: Hindi, one family phone, dictated intake, 4 check-ins, each answered by 2 voice notes of about 15 s, medicines for 14 days, 2 visit reminders, 1 SUMMARY by voice, 5% of patients get one escalation SMS. Outside the WhatsApp free tier.

| Step | Code | OpenAI | Sarvam | WhatsApp msgs |
|---|---|---|---|---|
| Intake (dictation) | `app/api/intake/dictation/route.ts:28`, `lib/ai/extract-plan.ts:137-159`, `maxTokens` 16,000 (`lib/config/constants.ts:7`), effort low (`lib/config/env.ts:33`) | 1 call, about 2,000 in / 1,500 out | 0 | 0 |
| Intake (upload, when used) | `app/api/intake/upload/route.ts:62-69`, `lib/ocr/sarvam-vision.ts` | 1 call | Parse, about 2 pages | 0 |
| Approve + card | `lib/db/approve.ts`, `app/api/patients/[id]/card/route.ts` | 0 | 0 | 0 |
| START | `lib/agent/whatsapp-agent.ts:281-285` | 0 | 1 TTS (~300 chars) | 4 (linked+help, plan table, voice, text) |
| Check-in prompt x4 | `:237-250` (TTS inside `say` per phone) | 0 | 4 TTS (~300 chars) | 12 (header, voice, text) |
| Replies x8 | `:332-389`: download, STT, `extractAnswers` (maxTokens 2000, minimal effort, `:122-124`), `say` | 8 calls, about 1,000 in / 250 out | 8 STT (15 s), 8 TTS (~110 chars avg) | 16 |
| Medicine reminders x14 | cron `:93-94`, `sendToFamily` `:224-234` | 0 | 14 TTS (~200 chars) | 28 |
| Visit reminders x2 | cron `:95-96` | 0 | 2 TTS (~100 chars) | 4 |
| SUMMARY x1 | `:154-166`: translate chunks of 900 (`lib/speech/sarvam.ts:98`), one TTS up to 2,400 chars | 0 | 1 STT, Translate ~1,200 chars, 1 TTS ~1,500 chars | 2 |
| Escalation (5%) | `lib/stubs/part-b.ts:35` | 0 | 0 | SMS, 1 segment |

### 4.3 Cost per patient (one full follow-up)

| Provider | Calculation | ₹ per patient |
|---|---|---|
| OpenAI | intake $0.0035 + answers 8 x $0.00075 = $0.0095 | 0.84 |
| Sarvam TTS | 300 + 1,200 + 880 + 2,800 + 200 + 1,500 = 6,880 chars x ₹0.002 | 13.76 |
| Sarvam STT | 9 x 15 s = 2.25 min x ₹0.49 | 1.10 |
| Sarvam Translate | 1,200 chars x ₹0.002 | 2.40 |
| Sarvam Document AI | 2 pages x ₹0.50 (only when a file is uploaded) | (1.00) |
| WhatsApp | 66 messages x ₹0.115 (₹0 while within 1,000 free service messages per number per month) | 7.59 |
| Twilio | 5% x $0.0832 x 88 | 0.37 |
| Vercel | per-patient function time is negligible; the fixed cost is dashboard polling (P1) | ~0.05 |
| Supabase | Pro $25/month fixed, spread over patients | fixed |
| **Total** | | **about ₹26 (₹27 with OCR)** |

With two family phones: check-in TTS doubles (the per-phone bug) and WhatsApp messages nearly double, so about ₹36.

Monthly at 10 hospitals and 5,000 patients: about ₹1.3 lakh variable plus about ₹4,000 fixed (Vercel Pro $20, Supabase Pro $25).

### 4.4 Cost cuts

| # | Cut | Where in code | Saving per patient |
|---|---|---|---|
| 1 | Cache TTS of fixed texts per language (check-in opener per hospital and care type, ask questions, green/amber/red, notApproved, voiceFailed, language set). Store the MP3 in Storage and the WhatsApp media id; re-upload only when the id expires. | `say()` `lib/agent/whatsapp-agent.ts:134-147`, `sendAudio` `lib/channels/whatsapp.ts:41-66` | ₹4.76 (TTS for START, 4 prompts, 8 replies) |
| 2 | TTS once per message, not once per phone, in check-in prompts. | `lib/agent/whatsapp-agent.ts:244-246` | ₹2.40 per extra family phone |
| 3 | Voice the medicine list only when it changes (drop "day N" from the spoken text, hash the text, reuse audio); or text only after day 3. | `lib/agent/reminders.ts:41-58`, cron `:93-94` | ₹4.80 (14 TTS to about 2); ₹5.60 plus 14 messages (₹1.61) if text only |
| 4 | Translate and voice SUMMARY once at approval (or first request), store text and media id. | `lib/agent/whatsapp-agent.ts:154-166` | ₹5.40 per repeat request |
| 5 | Do not generate audio when the 24-hour window is closed; send the template instead. | `sendCheckinPrompt`, `sendToFamily` | all TTS for quiet families (today it is pure waste) |
| 6 | Merge messages: put "Day N check-in" into the opener; merge "linked + help" with the plan table. | `:245`, `:281-283` | 5 messages, ₹0.58 |
| 7 | Answer extraction on gpt-5-nano after a small eval set (the code already validates output and fails safe to amber). | `extractAnswers` `:109-131` | ₹0.42 (₹0.53 to ₹0.11) |
| 8 | Skip the model when regex is enough: a single pending yes/no or 0-10 question, "theek hai / sab theek", menu digits. Also skip it for a first greeting when no check-in is open. | `:357-366` | about half the answer calls, plus 1-3 s latency each |
| 9 | Prompt caching: keep system text and schema first and identical; long static prefixes get the cached rate ($0.025 vs $0.25 per 1M). Lower intake `maxTokens` from 16,000 to 4,000 to cap runaway output. | `lib/ai/openai.ts:70-86`, `lib/config/constants.ts:7` | small (about ₹0.05), but caps worst case |
| 10 | SMS: send a short ASCII English text with the ward number (1 segment). A 600-char Hindi SMS is about 9 segments, about ₹66 (`lib/channels/sms.ts:20`). Move to a DLT-registered Indian provider for production (price unverified). | `lib/agent/whatsapp-agent.ts:145`, `lib/channels/sms.ts:20` | up to ₹60 per red SMS fallback |
| 11 | Dashboard refresh every 30 s or Realtime. | `app/(staff)/dashboard/live.tsx:22` | about 83% fewer invocations and CPU per open tab |
| 12 | Auto-close follow-ups (A5). | cron `:52` | ₹0.63 per extra reminder day avoided |
| 13 | One WhatsApp number per hospital: each gets 1,000 free service messages a month (about 15 patients). | A9 | up to ₹115 per hospital per month |

After cuts 1, 3, 6 and 7: about **₹15.4 per patient**; with text-only medicine reminders, about **₹13**. At 5,000 patients a month that is about ₹0.65 to ₹0.75 lakh instead of ₹1.3 lakh.

---

## 5. Scaling roadmap

**Now (this week, before any more demos)**
- Separate demo deployment; disable the public admin account on real data (S1).
- Decide on the cron: pause it (`MESSAGING_PAUSED=true`) until templates exist, and fix HANDOVER (A2, R5).
- Run migration 0006 (A8).
- Change the red template text to a promise the system keeps (U1).
- Send the red reply before writing the flag (A7); treat DB errors as "retry", not "unknown" (A6).
- Fix per-phone TTS and template-audio caching (cost cuts 1, 2).

**Before the first real hospital**
- Server-side red alert on creation plus scheduled escalation (A1).
- Approved utility templates, delivery status webhooks, `pending/sent/failed` check-ins (A2, U5).
- Durable inbound queue with dedupe by `wamid` and per-phone serialization (A3).
- Opt-in for every phone, including the patient's own (S2); dedicated join-code pepper (S3); void old codes (S4); atomic redemption (S6).
- RLS hardening, column grants, approved-plan trigger, RPCs for approve/edit (S5); indexes and `(select ...)` RLS wrapper (P2, P3).
- Supabase Pro with a tested restore; Vercel Pro; error tracking, log drain, alerts (R1, R2).
- DPDP basics: consent row, notice, retention job, processor agreements, deletion path, breach runbook (S8).
- Clinician-signed rulebooks, Kannada emergency words, native-speaker review (U3, U7).
- Auto-close (A5); integration tests for agent, webhook, cron, RLS (R4).

**At 10 hospitals**
- Per-hospital WhatsApp numbers resolved from `phone_number_id` (A9), or a BSP.
- Cron as fan-out jobs with per-hospital fairness and concurrency caps (A4).
- Realtime dashboard, pagination beyond 200 patients (P1, P5).
- Per-hospital spend caps in the database (S7) and a cost dashboard (TTS chars, LLM tokens, messages per patient).
- Staff-hospital membership table, admin UI for onboarding, MFA.
- CLI-driven migrations with staging (R3); Playwright E2E in CI.

---

## 6. What is already done well

- The safety split is real: the model only fills a strict yes/no schema (`lib/agent/checkin-agent.ts:10-27`), code and rulebooks decide (`lib/triage/rules-engine.ts:49-92`), any red rule ends the turn early, and emergency words go red before any model call (`lib/agent/whatsapp-agent.ts:359`).
- Family-facing text is fixed templates and code-built summaries, never model prose (`lib/agent/messages.ts:3-4`, `lib/agent/conversation.ts:86-102`).
- Webhook signature is checked on the raw body with constant-time compare and fails closed (`lib/channels/whatsapp-signature.ts:9-25`, `app/api/whatsapp/webhook/route.ts:31-36`).
- Input handling is careful: strict Zod bodies with size caps read as a stream (`lib/http/parse-body.ts:18-80`), magic-byte file checks (`lib/intake/validate-upload.ts:33-46`), sanitized model output with bounded lengths and real dates (`lib/ai/schemas.ts:68-110`), prompt-injection framing (`lib/ai/extract-plan.ts:44`).
- Logs drop PHI keys and mask phones and Aadhaar-like numbers (`lib/log.ts:6-58`); errors never leak stack traces (`lib/http/errors.ts:23-35`).
- Deny-by-default access in `proxy.ts` plus per-route `requireStaff` with roles, and RLS on every table with a CI check (`.github/workflows/ci.yml:64-82`).
- Open-redirect protection on sign-in (`lib/auth/redirect.ts:3-7`); Google sign-in admits only existing staff (`app/auth/callback/route.ts:27-32`).
- Graceful degradation when Sarvam or OpenAI fail (section 3.1 table); an off switch for all messaging (`lib/config/env.ts:23-26`).
- Good security headers, `store: false` for OpenAI, Aadhaar stripping at every entry point, CI with gitleaks, Semgrep, audit, and a pre-commit secret guard.
- Clear docs and a DEVLOG that make handover easy.
