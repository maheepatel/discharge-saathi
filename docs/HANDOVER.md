# HANDOVER: read this first (for any new chat, model or developer)

Last updated 30 Nov 2026. Repo: https://github.com/maheepatel/discharge-saathi (branches `main` = `part-a`; `part-b` = teammate, unused so far). Local folder: `D:\Vibe coing apps\discharge-saathi`.

## 1. What it is
**Discharge-Saathi**: a voice-first follow-up assistant for Indian hospitals, starting with C-section mothers. Built for Scaler × Wispr Flow "India Runs on Voice", Round 2 (deadline 30 Nov 2026, 11:59 PM).
- The doctor dictates the discharge plan once (Wispr Flow).
- AI turns it into a strict form, and a nurse approves it.
- The family gets WhatsApp voice notes and check-ins on days 1, 3, 7 and 14 in Hindi, Tamil, Kannada or English.
- Clinician-signed rules **in code** (never the AI) mark red, amber or green.
- The nurse dashboard shows red first; a red case not called in 2 h escalates.

## 2. Hard rules (from the owner, never break)
1. **Never commit keys or env files.** Only `.env.example`, with empty values. `.githooks/pre-commit` enforces this (`git config core.hooksPath .githooks`).
2. **Only the owner (maheepatel) and one teammate are git authors.** No `Co-Authored-By` or "generated with" lines (the hook blocks them).
3. **Security first:**
   - Deny by default.
   - No personal or health data in logs.
   - No Aadhaar numbers anywhere (`stripAadhaar`).
   - Secrets server-only.
4. The AI never makes a safety decision. Nothing reaches a family before a nurse approves.
5. Ask the owner before adding any npm package.
6. Push only to `part-a` (owner) or `part-b` (teammate). `main` is updated by fast-forward when told.
7. **Record every change and decision in `docs/DEVLOG.md`** (newest first, with commit hash) and lasting decisions in `docs/DECISIONS.md`.
8. Wispr Flow is the main input. Keep the UI scannable (chips, cards, numbers), not paragraphs. Responsive. Consistent kit (`app/components/ui.tsx`).
9. Run `pnpm verify` (lint + typecheck + 270 tests) and `pnpm build`, and check in the browser, before calling anything done.

## 3. How to run
- **Docker:** `docker compose up --build` → http://localhost:3000 (no keys needed: demo mode).
- **Dev:** `pnpm install`, then `pnpm dev` → http://localhost:3000. Demo login: the sign-in form is prefilled with the demo doctor (`lib/demo/logins.ts`); works with `DEMO_MODE=true` too.
- **Real mode:** `.env.local` with `DEMO_MODE=false` plus keys (see the README table). Owner's real setup:
  - Supabase project (Mumbai), migrations 0001–0005 applied.
  - Hospital "Sunrise Multi-Speciality Hospital", owner = admin.
  - Google sign-in; WhatsApp test number +1 555 182 6105 (token verified).
- **Admin:** `pnpm admin hospital|staff|list` (see `scripts/admin.mjs`, `docs/GO_LIVE.md`).
- **Claude's preview** runs on port 5340 with `NEXT_DIST_DIR=.next-preview` and `DEMO_MODE=true` (set in `D:\Vibe coing apps\.claude\launch.json`), but `.env.local` has `DEMO_MODE=false` and wins, so it reads and writes the REAL Supabase data. Don't save test edits there.

## 4. Stack
Next.js 16 (App Router, Turbopack, `proxy.ts`) · TypeScript strict · Tailwind 4 · Zod 4 · Supabase (Postgres + Auth + RLS) via `@supabase/ssr` · OpenAI Chat Completions with strict json_schema (plain fetch; default `gpt-5-mini`, `OPENAI_REASONING_EFFORT=low`) · optional Claude (`@anthropic-ai/sdk`) · Sarvam (Vision OCR `doc-ai`, Saaras STT, Bulbul TTS → MP3) · Meta WhatsApp Cloud API (Graph v21.0) · `qrcode` · `mammoth` · `read-excel-file` · Vitest · Docker (standalone).

## 5. Where things are (one Next.js app = frontend + backend)
| Area | Files |
|---|---|
| Pages | `app/page.tsx` (public), `app/login/*`, `app/(staff)/layout.tsx`, `app/(staff)/dashboard/*`, `app/(staff)/intake/*` (**New discharge**: voice box, upload, Excel), `app/(staff)/confirm/[patientId]/*` (℞ summary + Approve), `app/(staff)/card/[patientId]/*` (QR card) |
| API routes (backend) | `app/api/intake/{dictation,upload,excel}`, `app/api/plans/[id]/approve`, `app/api/checkins/[patientId]/trigger`, `app/api/flags/[id]/called`, `app/api/escalation/run`, `app/api/patients/[id]/card`, `app/api/demo/simulate-reply`, **`app/api/whatsapp/webhook`**, `app/api/health`, `app/auth/{google,callback}` |
| Front door | `proxy.ts` + `lib/auth/route-access.ts` (public allow-list; everything else needs login) |
| Auth | `lib/auth/*`, `lib/http/require-staff.ts` |
| AI | `lib/ai/extract-plan.ts`, `lib/ai/openai.ts`, `lib/ai/schemas.ts`, `lib/ai/demo-extract.ts` |
| Intake helpers | `lib/intake/*` (patient-details parser, resolve-patient, upload checks, DOCX, Excel/CSV rows) |
| **Sarvam** | `lib/ocr/sarvam-vision.ts` (OCR), **`lib/speech/sarvam.ts`** (STT + TTS) |
| **WhatsApp agent** | **`lib/agent/whatsapp-agent.ts`** (brain + orchestration), `lib/agent/checkin-agent.ts` (pure logic), `lib/agent/messages.ts` (4-language templates), `lib/channels/whatsapp.ts` (Graph API), `lib/channels/whatsapp-signature.ts` |
| Safety core | `lib/triage/*` (rules engine, emergency words), `content/rules/c-section.json` (DEMO-signed) |
| Flags | `lib/flags/*`, `lib/checkins/schedule.ts` |
| Data | `lib/db/*`, `lib/demo/*` (in-memory demo data), `supabase/migrations/0001–0005`, `supabase/setup-all.sql` (one paste) |
| Temporary | `lib/stubs/part-b.ts`, `lib/stubs/join-code.ts` (replace when Part B lands) |
| Docs | `docs/PRD.md`, `GO_LIVE.md`, `SUBMISSION.md`, `DEVLOG.md`, `DECISIONS.md` (D1–D15), `THREAT_MODEL.md`, `AI_PRACTICES.md`, `TESTING_PART_A.md`, `FILES.md`, `team/*` |
| Deck | `deck/Discharge-Saathi-deck.pdf` (10 slides), source `deck/slides.html` |

## 6. Done (all tested)
- Login (demo / email / Google, staff-only); deny-by-default front door; per-hospital row-level security.
- Voice-first intake:
  - One autofocused box, live "Heard" chips, Ctrl+Enter.
  - Patient details read from the dictation (parser + the same AI call); about 8 s per draft.
  - Upload of PDF, Word or photo (Sarvam OCR → OpenAI) and Excel/CSV import.
- **Hands-free dictation:** one sentence fills name, phone, language and date; saying "create draft / submit / done / bas" submits. Verified in the browser.
- Hospital-style ℞ summary (1-0-1 codes), Approve, discharge card with QR.
- **QR → WhatsApp:** QR is `wa.me/<hospital number>?text=START <code>`; the agent links the phone (`redeemJoinCode` in `lib/stubs/part-b.ts`), then sends welcome + medicine table + first question.
- **Structured WhatsApp messages** (`lib/agent/messages.ts`, `lib/agent/plan-message.ts`): bold titles, numbered questions, monospace medicine table, 108 line; voice reads `speakable()` text.
- **SMS fallback** (`lib/channels/sms.ts`, Twilio): red replies that fail on WhatsApp, and ward alerts. Needs `TWILIO_*` keys; logs only without them.
- **Test files** in `samples/` (all made-up): English/Hindi summaries as PDF, photo and Word; Excel/CSV list; dictation script; WhatsApp replies.
- Check-in trigger; red-first flag cards, Mark called, escalation; demo "simulate reply" tool.
- **WhatsApp voice agent:**
  - Webhook with signature check.
  - Sender → patient, approved plans only.
  - Voice → Sarvam STT → strict answers → rules → voice + text reply → flag.
  - **Tested end to end from a real phone (30 Nov):** "Hi" → Hindi voice note + text check-in.
- **Live:** https://discharge-saathi-iota.vercel.app · **Status page** `/status` shows every connected tool live (first place to look when something breaks).
- **Condition-aware care** (`lib/agent/care.ts`, `content/rules/*.json`): questions + rules per care type; **SUMMARY** read-aloud (Sarvam Translate) and **LANGUAGE** switch on WhatsApp (`lib/agent/conversation.ts`). New rulebooks are drafts: clinician sign-off needed before real patients.
- **Daily reminders** (`lib/agent/reminders.ts`, sent by `/api/cron/checkins`): today's medicines by time of day, doctor-visit reminder the day before and on the day. Deploy steps: `docs/DEPLOY.md`.
- **Follow-ups:** dashboard "Send day N" sends on WhatsApp; daily job `/api/cron/checkins` (needs `CRON_SECRET`) sends due days automatically.
- Docker, judge README (env var names, never values), 10-slide explanatory deck (`deck/`, corporate style, no citations on slides), video script.

## 7. Pending
1. **Phone test of the WhatsApp agent**, including scanning the card QR and an SMS test with Twilio keys (owner: ngrok + Meta webhook; steps in `SUBMISSION.md`).
2. Make the repo public; close the Dependabot PRs; `docker compose up` test; record the YouTube video; submit.
3. Part B work still open (B1 editing done 8 Dec; check-in progress saved in Supabase table `conversations` once migration 0006 is run; STOP opt-out done):
   - Home-plan voice note after approval (B2), teach-back (B3).
   - Join codes + contacts now work through WhatsApp (`START <code>`); a `/start/<code>` web page is still open (B8).
   - Family web chat (B4).
   - Approved WhatsApp templates for business-initiated messages.
4. Before real patients:
   - Clinician signs the rulebook.
   - Native speakers review the Tamil and Kannada templates.
   - Legal review of privacy/terms.
   - OpenAI/Sarvam data terms checked.
   - Backups on.
   - Everything in `LAUNCH.md` ticked.
5. Playwright end-to-end tests (needs owner OK for the package).

## 8. Gotchas learned
- Supabase URL must be the origin only (no `/rest/v1/`). The code now strips it.
- New Supabase projects need explicit GRANTs (migration 0005), or you get "permission denied".
- Only one `next dev` per build folder (hence `.next-preview` for Claude).
- After adding exports from the shell, restart `pnpm dev` (Turbopack served stale modules).
- Vercel request body limit is 4.5 MB: photos are shrunk in the browser.
- WhatsApp free-form replies work only for 24 h after the family writes. Outside that window, use approved templates. The temporary token expires every 24 h.
- Python heredocs eat `\b` and `\d` in regexes (they become control characters). Edit TS regexes with the Edit tool, then check for chr(8).
- No WhatsApp messages arriving although Verify works? The WhatsApp account must list *your* app in `GET /{WABA_ID}/subscribed_apps`; fix with `POST /{WABA_ID}/subscribed_apps`. The webhook "Test" button sends a fake sample, not a real message. ngrok's address changes on every restart: update the Callback URL.
- Sarvam TTS: send `model` and `output_audio_codec: "mp3"` (WhatsApp can't play WAV). Doc AI: `output_format: "md"`, not "markdown".
- gpt-5 models: use `max_completion_tokens` and `reasoning_effort`; low effort made intake 4× faster.
