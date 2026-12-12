# HANDOVER: start every new session here

Last updated 10 Dec 2026. This file alone should be enough to continue in a fresh session. Read only the sections you need; open other docs only when a section points to them.

**Start a new session with:** "Read `docs/HANDOVER.md`, then the top entry of `docs/DEVLOG.md`. Then [your task]."

---

## 1. Summary
**Discharge-Saathi**: a voice-first follow-up assistant for Indian hospitals, for **every patient going home** (fever, malaria, dengue, stitches, surgery, fracture, pregnancy) and whoever cares for them at home. Copy is gender-neutral, never "C-section only".
- The doctor dictates the discharge plan once (Wispr Flow) → AI fills a strict form → a nurse checks, edits and approves it.
- The family scans a QR card → WhatsApp voice notes and check-ins in Hindi, Tamil, Kannada or English.
- Clinician rules **in code** (never the AI) mark each reply red, amber or green; the nurse dashboard shows red first.
- Built for the Scaler × Wispr Flow "India Runs on Voice" hackathon. Edge over competitors (Aakhyan, Medismo PatientVoice, which do WhatsApp reminders): doctor-side voice intake plus clinician-rule triage.

## 2. Where things stand (12 Dec 2026)
- **Live:** https://discharge-saathi-iota.vercel.app (Vercel auto-deploys `main`). Repo: github.com/maheepatel/discharge-saathi. Work on `part-a`, then push `part-a` and `part-a:main`.
- **Real Supabase data:** hospital "Sunrise Multi-Speciality Hospital". 9 test patients: 6 `closed` (were linked to the owner's phone), 1 approved, 2 drafts.
- **Daily jobs are ON** (`vercel.json`): check-ins 03:30 UTC (09:00 IST); medicine reminders `/api/cron/reminders?slot=morning|afternoon|night` at 02:30, 07:30, 14:30 UTC (≈08:00, 13:00, 20:00 IST). Vercel Hobby allows 100 daily crons with ±59 min timing. To stop: `MESSAGING_PAUSED=true` or empty the crons list.
- **Owner to do (12 Dec):**
  1. Paste `supabase/upgrade.sql` (migrations 0006–0012) in Supabase → SQL Editor. Every migration is safe to re-run; `setup-all.sql` is for a new project. Full owner steps: `docs/GO_LIVE_STEPS.md`. **0008 and 0010 matter most:** without 0008, check-ins on the new days fail the old `day in (1,3,7,14)` check; without 0010 (dose log, appointments, nurse notes) these fall back to server memory and are lost on redeploy.
  2. Vercel env: if `OPENAI_MODEL` is set to `gpt-5-mini`, change it to `gpt-5.4-mini` or delete it (gpt-5-mini was retired: 404 "deprecated"). Redeploy.
  3. Change the passwords of the two demo Supabase users (the old ones are public in git history).
  4. Staff table: set `phone_e164` and `receives_escalations = true` for the doctors/nurses who should get red-alert SMS.
  5. A free scheduler (cron-job.org) hitting `GET /api/cron/escalate` every 5 min with `Authorization: Bearer <CRON_SECRET>` (red re-alerts + SMS backups without a browser).
  6. Optional `GROQ_API_KEY` (fallback when OpenAI fails; text only). Setting it sends check-in replies and nurse dictation to Groq too: decide on its data terms first.
  7. Create the WhatsApp template `medicine_reminder` (Utility, 2 variables, Taken / Not taken buttons) in every language you use, then set `WHATSAPP_REMINDER_TEMPLATE=medicine_reminder` (`docs/TWILIO_SETUP.md` §2). Without it, reminders reach only families who wrote in the last 24 h. Test once that the tapped button returns our payload `dose|<id>|taken`.
  8. SMS in India: DLT sender ID + templates before any SMS reaches Indian phones (`docs/TWILIO_SETUP.md`).
  9. Demo phone today and WhatsApp for everyone: follow `docs/WHATSAPP_GO_LIVE.md`. WhatsApp for everyone: replace Meta's test number with a real business number (section 10). The test number only answers numbers on its allowed list.
- Tests: 418 passing.

## 3. Hard rules (never break)
1. Never commit keys or env files. Only `.env.example` with empty values. Keys live in `.env.local` (and Vercel). `.githooks/pre-commit` enforces this (`git config core.hooksPath .githooks`).
2. No `Co-Authored-By` or "generated with" lines in commits (the hook blocks them). Only the owner (maheepatel) and one teammate are authors.
3. Ask the owner before adding any npm package.
4. No personal or health data in logs. No Aadhaar numbers anywhere (`stripAadhaar`). Secrets server-only.
5. The AI never makes a safety decision. Nothing reaches a family before a nurse approves.
6. Edit TypeScript regexes with the Edit tool, never Python heredocs (they turn `\b` into control characters).
7. Before calling anything done: `pnpm verify` (lint + typecheck + tests), `pnpm build`, browser check for UI, an entry in `docs/DEVLOG.md` (newest first), commit, push `part-a` then `part-a:main`. If `main` has new commits (owner edits on GitHub), merge `origin/main` into `part-a` first. Never force-push.
8. UI: scannable (chips, cards, numbers), responsive, built from `app/components/ui.tsx`.

## 4. How to run
- **Dev:** `pnpm install`, `pnpm dev` → http://localhost:3000. Sign-in form is prefilled with the demo doctor (`lib/demo/logins.ts`).
- **Claude's preview:** launch config `discharge-saathi`, port 5340 (`D:\Vibe coing apps\.claude\launch.json`). ⚠ `.env.local` has `DEMO_MODE=false`, which wins, so the preview reads and writes the **real** Supabase data. Don't save test edits there.
- **Demo mode** (no keys, in-memory made-up data): `DEMO_MODE=true`. Docker: `docker compose up --build` (untested: this PC has no WSL).
- **Admin script:** `pnpm admin hospital|staff|list` (`scripts/admin.mjs`, needs `.env.local`).
- **One-off DB scripts:** put a temp `.mjs` in `scripts/`, run with `node --env-file=.env.local`, delete it after. Mask phone numbers in output.
- New migration → `node scripts/setup-sql.mjs` regenerates `supabase/setup-all.sql`. There is no DB connection string, so the owner pastes SQL into the Supabase SQL Editor.

## 5. Stack
Next.js 16 (App Router, Turbopack, `proxy.ts` instead of middleware; read `node_modules/next/dist/docs/` before using new APIs) · TypeScript strict · Tailwind 4 · Zod 4 · Supabase (Postgres + Auth + RLS) · OpenAI Chat Completions with strict JSON schema (`gpt-5-mini`, low effort; optional Claude) · Sarvam (Vision OCR, Saaras STT, Bulbul TTS → MP3, Translate) · Meta WhatsApp Cloud API v21.0 · Twilio SMS (optional) · Vitest · Vercel.

## 6. Features and how each works

### 6.1 Sign-in and access
- Staff only (roles `doctor`, `nurse`, `admin`). Email/password or Google. Families never have accounts.
- `proxy.ts` + `lib/auth/route-access.ts`: public allow-list (landing, login, privacy, terms, `/media/*`, webhook, health); everything else needs login.
- API routes call `requireStaff({ roles })` (`lib/http/require-staff.ts`). Pages call `requireStaffPage()`.
- Row-level security: staff see only their hospital's rows (`current_hospital_id()`).
- Demo logins: `demo.doctor@example.com` (role admin, labelled "Doctor + admin") and `demo.nurse@example.com`. Passwords in README / `lib/demo/logins.ts`. They work in demo mode only; the live login page no longer shows or prefills them. **Owner: change the passwords of these two Supabase users** (the old ones are public in git history).

### 6.2 New discharge (intake) — `app/(staff)/intake/*`
- **Dictate:** one autofocused box. Wispr Flow fills it; live "Heard" chips show name, phone, language, date read from the words (`lib/intake/patient-details.ts`). Ending with "create draft / submit / done / bas" submits by itself. Or the in-page **Speak with Wispr** mic (needs `WISPR_API_KEY`): browser 16 kHz WAV → `POST /api/intake/transcribe` → Wispr REST (`lib/speech/wispr.ts`). Dictation extraction runs with `reasoning_effort: minimal` (~4-5 s).
- `POST /api/intake/dictation` → `extractPlan` (`lib/ai/extract-plan.ts`) → `sanitizePlanFields` (`lib/ai/schemas.ts`: real dates, length limits, no Aadhaar; anything dropped goes to `uncertain`) → `createDraft` (`lib/db/plans.ts`). About 8 s.
- **Upload** PDF/Word/photo: `POST /api/intake/upload` → Sarvam Vision OCR (`lib/ocr/sarvam-vision.ts`) or mammoth for DOCX → same extraction. Photos shrunk in the browser (Vercel 4.5 MB limit).
- **Excel/CSV list:** `POST /api/intake/excel` → many patients at once, plan added later.
- Test files in `samples/` (all made-up).

### 6.3 Review, edit, approve — `app/(staff)/confirm/[patientId]/*`
- Hospital-style summary: patient block, ℞ table with 1-0-1 codes (`lib/text/dose-code.ts`), care sections, the original text beside it. Amber rows = fields the AI was unsure of.
- Shows which follow-up plan (care type) the patient gets and the exact check-in questions.
- **Edit plan** (`plan-editor.tsx` → `PUT /api/plans/[id]` → `lib/db/edit-plan.ts`): staff only, draft only (409 once approved). Medicines, procedure, follow-up date/place, care lists, notes. Cleaned like AI output, clears `uncertain`, audit row `plan_edited`.
- **Approve** (`POST /api/plans/[id]/approve` → `lib/db/approve.ts`): needs at least one medicine; sets `approved_by/at`, patient → `approved`, audit row. Idempotent.

### 6.4 One report with the QR — `app/(staff)/confirm/[patientId]/report-print.tsx`
- **Approve & print report** (one click): approve → `POST /api/patients/[id]/card` issues a single-use join code (hash stored only, 14 days; `issueJoinCode` in `lib/stubs/part-b.ts`, voids older unused codes) → the QR block appears inside the discharge report → print dialog. One paper for the family. Reprint = new code. `/card/<id>` redirects here.
- QR = `wa.me/<hospital WhatsApp>?text=START <code>`. The family just presses send.

### 6.5 WhatsApp agent — `lib/agent/whatsapp-agent.ts` (`handleInbound`)
Webhook `app/api/whatsapp/webhook` checks Meta's signature (`lib/channels/whatsapp-signature.ts`), saves each message to the **inbound queue** (`lib/agent/inbound-queue.ts`, table `inbound_messages`, 0007; 503 if the DB is down so Meta retries), then drains it: same message id once; "Hi"/same START code from one phone within 10 min answered once; a service down before the first reply (`RetryLater` before `ctx.commit()`) → retried 1 min…6 h, 6 tries; drained also by the dashboard poll and the cron. Then one message → one reply, in this order:
1. `MESSAGING_PAUSED=true` → ignore everything (queue left pending).
2. Duplicate message id → ignore (queue primary key).
0. **Button taps first:** a dose reminder tap `dose|<id>|taken|missed` (`handleDoseTap`: phone must be a recipient of that patient, reminder ≤2 days old) and an appointment tap `appt|<ISO>` (`handleAppointmentTap`: approved plan, real OPD slot, books the plan's follow-up doctor).
3. **START <code>** → `redeemJoinCode` links the phone, then: short text hello → the discharge plan as one voice note (`spokenPlan`, grouped by time of day) → the medicine list as text (`lib/text/medicine-chart.ts`, AHRQ "My Medicines List" layout: "Morning: 1 tablet", course end date, no emoji) → help text. Teach-back was removed (owner's call).
4. Find the patient by phone (own number or linked contact; newest non-closed patient).
5. **STOP** (STOP / band karo / बंद करो / Tamil / Kannada) → opt-out for every patient that phone belongs to; reply in their language with 108 advice.
6. Unknown sender → generic reply, no data.
7. **LANGUAGE** (typed or spoken; menu 1-4) → saves `patients.language`.
8. Not approved yet → "not ready" reply.
9. Voice note → Sarvam STT (`lib/speech/sarvam.ts`); text as is. Aadhaar stripped.
10. **SUMMARY** ("summary", "डिस्चार्ज में क्या लिखा") → plan as plain sentences by code (`summaryEnglish`), Sarvam Translate, read aloud (one voice note up to ~2,400 chars ≈ 3 min) + text.
10b. **Booking** (`appointmentIntent`: "doctor se milna hai", "appointment", Tamil/Kannada words; skipped on emergency words) → preferred day/part from the message (LLM, code fallback) → voice note + list of 8 free OPD slots (Mon-Sat 10-13, 17-19 IST, `lib/appointments/slots.ts`) → tap books it (`lib/appointments/store.ts`). "cancel" cancels. If the message also mentions symptoms, the check-in rules run too. Day-before reminder from the daily job.
11. Otherwise a **check-in turn**: model fills a strict yes/no answer form (`AnswerExtractionSchema`, `lib/agent/checkin-agent.ts`), emergency words force red (`lib/triage/emergency.ts`), `nextTurn` asks the next missing question (at most one re-ask, then unanswered = amber) or finishes.
12. Finished → saves progress, writes answers + colour onto the open day-N `checkins` row (`completeOpenCheckin`), creates a flag if amber/red, replies with the fixed red/amber/green template. Red reply that fails on WhatsApp → SMS.
- Every reply = Sarvam voice note (MP3) first, then formatted text (`say()`); voice reads `speakable()` text. Templates in 4 languages: `lib/agent/messages.ts`, `lib/agent/conversation.ts`.
- **Progress storage:** `lib/agent/convo-store.ts` → table `conversations` (answers so far, asks, done, language-menu time; no message text). Falls back to memory if the table is missing or in demo mode.

### 6.6 Care types and rulebooks — `lib/agent/care.ts`, `content/rules/*.json`
- `careTypeOf()` picks by code from the plan's own words: c-section, surgery, fracture, dengue, respiratory (cough, cold, chest infection, with or without viral fever), fever (malaria/typhoid/viral fever), pregnancy, general.
- Surgery and C-section rulebooks are re-tiered to the simulated v1 set (research E2: 74% of check-ins flagged before, ~13-14% after): single mild symptoms and missed medicines no longer flag; pain ≥4 flags only from day 7 (`minDay`); fever two check-ins running flags (`prev: true`). Rules can use `minDay` and `prev` (`lib/triage/types.ts`).
- Each type has its own questions (4 languages) and rulebook. Rules engine: `lib/triage/rules-engine.ts`.
- `c-section.json` is DEMO-signed; all others are **DRAFT**: a clinician must sign before real patients. The review page shows a "Draft rules" chip.

### 6.7 Follow-ups and reminders
- **Medicine reminders per time of day** (`/api/cron/reminders`, `sendDoseReminder`): one message per morning/afternoon/night with that time's tablets and **Taken / Not taken** buttons, only while each course runs, only from the approved plan. The row is claimed in `dose_reminders` before sending (no doubles); the tap is stored there and shown on the patient page. SMS only if WhatsApp refuses or does not deliver. Medicines that are weekly, every 6 h or without timing get no reminder; the review page warns.
- **Check-in days follow the plan** (`lib/checkins/plan-schedule.ts`): wounds and pregnancy on days 3, 6, 9, 12, 15; short courses (viral fever, cold/cough, dengue, general) the day after the longest course ends and 3 days later (3-day course → days 4 and 7). Questions follow the care type (cough for respiratory). Migration 0008 allows any day 1-30.
- **Voice text:** `speakable(text, lang)` reads "/" as or/या/அல்லது/ಅಥವಾ, "0-10" as "0 to 10", and drops emoji, bullets and markdown.
- **SMS backup** (`lib/agent/sms-backup.ts`, migration 0009): a reminder WhatsApp refuses → short native-language SMS at once; accepted but not delivered within 2 h (Meta status webhook) → SMS then.
- **Manual:** dashboard "Send day N" → `POST /api/checkins/[patientId]/trigger` → `sendCheckinPrompt`.
- **Daily job** `GET /api/cron/checkins` (header `Authorization: Bearer <CRON_SECRET>`; scheduled daily 09:00 IST; also retries queued inbound messages): due check-in + today's medicines grouped morning/afternoon/night + doctor-visit reminder the day before and on the day (`lib/agent/reminders.ts`). Newest patient first; **each phone gets at most one of each kind per run**; phones that sent STOP are skipped (`recipients()`).
- WhatsApp allows free-form messages only within 24 h of the family's last message. Outside that, approved templates are needed (not built yet).

### 6.8 Flags, escalation, SMS
- Amber/red replies create flags (`lib/flags/*`) with rule ids and a short excerpt.
- Dashboard: red first, "Mark called" (`POST /api/flags/[id]/called`).
- **Red flag → SMS at once** to the ward phone and every staff member with `receives_escalations` + a phone (`createFlag` → `sendStaffAlert`): first name, day, reason, "call the family now". Works with no dashboard open.
- **Re-alert after 2 h** if nobody pressed Mark called: `escalateAllOverdue()` runs from the daily job, from any WhatsApp traffic (once a minute), from `GET /api/cron/escalate` (point a scheduler at it) and from open dashboards. Without Twilio keys it only logs.

### 6.9 Dashboard and status
- `app/(staff)/dashboard/*`: alerts first (red, then amber), then patients at home (condition left; Day N + health colour from the latest reply or open flag right), booked visits with Confirm / Seen / No-show / Cancel (`PATCH /api/appointments/[id]`, forward moves only), past patients, stats, live refresh.
- `app/(staff)/patients/[id]`: pinned long-term conditions, allergies ("not recorded" shown separately from none) and open problems; recovery stage slider + wave (green up, amber flat, red down; never fills a missing day); medicines table with end dates and Taken/Not taken counts; visits; **nurse notes** (Wispr or typing → `POST /api/patients/[id]/notes/draft` sorts it into a report, never adds facts, rules-only in demo → nurse edits → Sign and save → Print sheet with the raw words); timeline from earlier stays to today.
- `app/(staff)/nursing`: Nurse visits, 31 dictated report formats → draft → approve → `nurse_reports` (migration 0011). `app/(staff)/settings`: hospital name/numbers (admin). WhatsApp tablet photos: `lib/vision/*` (design in `docs/MEDICINE_PHOTO_AND_NURSE_REPORTS.md`).
- `app/(staff)/handover`: shift handover sheet (I-PASS order) from alerts, home check-ins, dose replies, visits and 24 h nurse notes; print.
- WhatsApp medicine questions are answered by code from the approved plan (`medicineQuestion`/`medicineAnswer`).
- Plans now carry `conditions` and `allergies`; an allergy clash (e.g. penicillin vs amoxicillin) joins the dose warnings, and `POST /api/plans/[id]/approve` refuses (409) unless the nurse confirmed the warnings.
- `/status` (`lib/status/checks.ts`): live checks of Supabase, OpenAI, Sarvam, WhatsApp token and number, Meta webhook target, account-app link, Twilio, cron secret, each with a Fix line. First place to look when something breaks.

### 6.10 Off switches
- `MESSAGING_PAUSED=true`: nothing is sent (WhatsApp, SMS), incoming ignored, cron returns early.
- STOP from a family phone: only that phone.
- Closing a patient (`status = closed`): no reminders, replies go to their other patients only.

## 7. Data model (`supabase/migrations/0001–0010`)
| Table | Holds |
|---|---|
| `hospitals`, `staff` | Hospital, WhatsApp/ward numbers; staff with role |
| `patients` | Name, phone, language, procedure, discharge date, status (`draft`/`approved`/`onboarded`/`needs_explaining`/`closed`) |
| `plans` | Raw text, `fields` (PlanFields JSON), approval |
| `patient_contacts` | Family phones per patient; `whatsapp_opt_in_at` null = sent STOP |
| `join_codes` | Hashed single-use card codes |
| `checkins` | Day 3/6/9/12/15 rows: answers, level, completed_at |
| `flags` | Amber/red alerts, called/escalated |
| `conversations` | Check-in progress per patient (0006, **not run yet**) |
| `dose_reminders` | One row per patient/day/time of day; Taken/Not taken (0010) |
| `appointments` | OPD bookings; one active booking per hospital slot (0010) |
| `nurse_notes` | Raw dictation + structured report, author (0010) |
| `messages` | Exists, unused (chat history deliberately not stored) |
| `audit_log`, `unmatched_senders`, `consents` | Who did what; unknown senders (30-day retention) |

## 8. File map
| Area | Files |
|---|---|
| Pages | `app/page.tsx`, `app/login/*`, `app/(staff)/{dashboard,intake,confirm,card,status}/*` |
| API | `app/api/{intake,plans,checkins,flags,escalation,patients,cron,whatsapp,health,demo}/*`, `app/auth/*` |
| Agent | `lib/agent/*` (whatsapp-agent, convo-store, checkin-agent, care, conversation, messages, plan-message, reminders) |
| AI / speech | `lib/ai/*`, `lib/ocr/*`, `lib/speech/*` |
| Safety | `lib/triage/*`, `content/rules/*.json` |
| Data | `lib/db/*`, `lib/demo/*`, `supabase/*` |
| Channels | `lib/channels/{whatsapp,sms,whatsapp-signature}.ts` |
| Temporary | `lib/stubs/part-b.ts` (join codes, staff alert) |
| Tests | `tests/unit/*.test.ts` (Vitest; `server-only` stubbed) |
| Pitch | `deck/` (PDF + HTML), `public/media/discharge-saathi-motion.mp4` (1:21 demo), README |

## 9. Environment variables (names only; values in `.env.local` and Vercel)
`DEMO_MODE`, `MESSAGING_PAUSED`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`, `LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `SARVAM_API_KEY`, `OCR_PROVIDER`, `WISPR_API_KEY`, `WHATSAPP_ACCESS_TOKEN` (never-expiring System User token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `WHATSAPP_REMINDER_TEMPLATE`, `WHATSAPP_REMINDER_TEMPLATE_LANG`, `GROQ_API_KEY`, `GROQ_MODEL`, `CRON_SECRET`, `AI_DAILY_CALL_LIMIT`, `DEMO_SESSION_SECRET`, `NEXT_PUBLIC_DEMO_{DOCTOR,NURSE}_{EMAIL,PASSWORD}`.

## 10. Deploy and operations
- Push to `main` → Vercel deploys. Steps and Meta webhook setup: `docs/DEPLOY.md`.
- Meta webhook → `https://discharge-saathi-iota.vercel.app/api/whatsapp/webhook`. WhatsApp test number +1 555 182 6105.
- Turn the daily job back on: add `{ "path": "/api/cron/checkins", "schedule": "30 3 * * *" }` (03:30 UTC = 09:00 IST) to `vercel.json` crons.

### WhatsApp for any number (not just the test list)
Meta's test number (+1 555 182 6105) replies only to numbers on its allowed list (5 at most); everyone else's message reaches our webhook but our reply is refused (Meta error 131030, now logged as `metaCode` with a hint). To serve any family:
1. Meta Business Suite → WhatsApp Manager → **Add phone number**: a real number that is not on the WhatsApp app (a new SIM, or delete WhatsApp from it first). Verify by SMS/call.
2. Set a display name (hospital name) and wait for approval (usually minutes to a day).
3. Add a payment method to the WhatsApp Business Account (service replies within 24 h of the family's message are free; business-started messages are paid).
4. Business verification raises the limit on business-started conversations (unverified: 250 a day). Replies to families who message first are not capped.
5. Business Settings → System users → create one, give it the app + WhatsApp account, generate a **permanent token** (whatsapp_business_messaging, whatsapp_business_management).
6. Vercel env: `WHATSAPP_PHONE_NUMBER_ID` = the new number's id, `WHATSAPP_ACCESS_TOKEN` = the permanent token. App → **Live mode**. Redeploy. Webhook stays the same.
7. Supabase `hospitals.whatsapp_display_e164` = the new number (the QR on the report uses it). Print new reports.

## 11. Next / open work
1. Owner steps in section 2.
2. Approved WhatsApp templates for messages outside the 24 h window (needed before the daily job is useful for quiet families).
3. Dashboard buttons: "End follow-up" (close patient) and "Unlink phone".
4. `/start/<code>` web page (B8); family web chat (B4); SMS backup for check-in questions (reminders and red alerts have it); "Not taken" reason buttons and escalation after 2 unanswered doses (D4); phone/IVR fallback for families without WhatsApp; ABDM FHIR export.
5. Before real patients: clinician signs every rulebook; native speakers review Tamil/Kannada text; legal review of privacy/terms; OpenAI/Sarvam data terms; backups; `LAUNCH.md` all ticked.
6. Playwright end-to-end tests (needs owner OK for the package). Docker test needs WSL.
7. Separate task card exists: set up Claude Code following Lydia's (Anthropic) 6-step guide.

## 12. Gotchas
- Supabase URL must be the origin only (code strips `/rest/v1/`). New projects need explicit GRANTs (0005).
- Only one `next dev` per build folder (preview uses `.next-preview`). After adding exports from the shell, restart dev (stale Turbopack modules).
- WhatsApp messages not arriving although Verify works: `POST /{WABA_ID}/subscribed_apps` must list our app. The webhook "Test" button sends a fake sample.
- Sarvam TTS: send `model` and `output_audio_codec: "mp3"` (WhatsApp can't play WAV); up to 2,500 chars per request. Doc AI: `output_format: "md"`.
- gpt-5 models: `max_completion_tokens` and `reasoning_effort`; low effort made intake 4× faster.
- GitHub won't play big repo videos: the demo MP4 is served from the site (`/media/...`).
- The permission checker may block live-data writes and pushes from Claude: ask the owner, then retry.

## 13. Other docs (open only when needed)
`DEVLOG.md` (every change, newest first) · `DECISIONS.md` (D1–D15) · `PRD.md` · `DEPLOY.md` · `GO_LIVE.md` · `SETUP.md` · `THREAT_MODEL.md` · `SECURITY_REVIEW.md` · `AI_PRACTICES.md` · `ENGINEERING.md` · `QA_CHECKLIST.md` · `FILES.md` · `SUBMISSION.md` · `team/*` · `samples/README.md` · `FINAL_CHANGES.md` (older owner checklist).
