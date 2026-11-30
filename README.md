# Discharge-Saathi

**The doctor speaks once. The family hears the care plan in their own language. The nurse sees only the patients who need a call.**

A voice-first discharge and follow-up assistant for Indian hospitals, starting with C-section mothers. Built for the Scaler × Wispr Flow *India Runs on Voice* hackathon.

## Run it in one command

```bash
docker compose up --build
```

Open **http://localhost:3000** → **Open the ward demo** → **Continue as demo nurse**.

- **No keys needed.** With no `.env` file it runs in demo mode: made-up patients, keyword extraction, every screen working.
- For live AI and a real database: `cp .env.example .env`, fill in the keys below, and run the command again.

Without Docker (Node 20.18+ and pnpm 10):

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

## Environment variables and API keys

This table lists **names and where to get each value, never the values themselves.** Real values go only in your own `.env` (Docker) or `.env.local` (pnpm). Both are git-ignored and docker-ignored, and a pre-commit hook blocks them, so keys never reach GitHub or the image.

| Variable | Needed for | Where to get it | Secret? |
|---|---|---|---|
| `DEMO_MODE` | `true` = demo data, no login set-up; `false` = real database and logins | — | no |
| `OPENAI_API_KEY` | AI reading of dictation, PDFs, photos | platform.openai.com → API keys | **yes** |
| `OPENAI_MODEL` | Model name (default `gpt-5-mini`) | — | no |
| `OPENAI_REASONING_EFFORT` | `low` keeps intake fast (~8 s) | — | no |
| `LLM_PROVIDER` | `auto` / `openai` / `anthropic` | — | no |
| `ANTHROPIC_API_KEY` | Optional alternative to OpenAI | console.anthropic.com | **yes** |
| `SARVAM_API_KEY` | Sarvam Vision OCR for photos, Indic speech | dashboard.sarvam.ai → API keys | **yes** |
| `OCR_PROVIDER` | `auto` uses Sarvam when its key is set | — | no |
| `WISPR_API_KEY` | Optional Wispr API speech-to-text (doctors use the Wispr Flow app regardless) | Wispr (by request) | **yes** |
| `NEXT_PUBLIC_SUPABASE_URL` | Database (real mode) | Supabase → Project Settings → Data API (just `https://<ref>.supabase.co`) | no (public) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Database from the browser, limited by row-level security | Supabase → Project Settings → API Keys | no (public) |
| `SUPABASE_SECRET_KEY` | Server-only database access | Supabase → API Keys → Secret | **yes** |
| `NEXT_PUBLIC_SITE_URL` | Google sign-in return URL, QR links | Your URL, e.g. `http://localhost:3000` | no |
| `WHATSAPP_ACCESS_TOKEN` | Sending WhatsApp messages | Meta for Developers → WhatsApp → API Setup | **yes** |
| `WHATSAPP_PHONE_NUMBER_ID` | Which WhatsApp number sends | Same page (the ID, not the number) | no |
| `WHATSAPP_APP_SECRET` | Verifying Meta's webhook signature | App settings → Basic | **yes** |
| `WHATSAPP_VERIFY_TOKEN` | Webhook handshake | You make it up (32+ random chars) | **yes** |
| `CRON_SECRET` | Protects the daily follow-up job `/api/cron/checkins` | You make it up (32+ random chars) | **yes** |
| `TWILIO_ACCOUNT_SID` | SMS fallback for emergencies and ward alerts (optional) | twilio.com → Console → Account Info | no |
| `TWILIO_AUTH_TOKEN` | Same | Same page | **yes** |
| `TWILIO_FROM_NUMBER` | The number SMS comes from | Twilio → Phone Numbers (India at scale needs DLT registration) | no |
| `DEMO_SESSION_SECRET` | Signs demo logins (set on a server, 32+ chars) | You make it up | **yes** |
| `AI_DAILY_CALL_LIMIT` | Daily AI cost cap per hospital (default 500) | — | no |

`NEXT_PUBLIC_*` values are meant to be public: they reach the browser, and the database protects data with row-level security. Everything marked **yes** stays on the server.

Real-mode setup (database, Google sign-in, staff logins, WhatsApp): see [docs/GO_LIVE.md](docs/GO_LIVE.md).

## How it works

1. **The doctor dictates once** with Wispr Flow into a single box. Patient name, WhatsApp number, language, date and the full plan are read from those words. A PDF, Word file, phone photo or the day's Excel list works too.
2. **AI fills a strict schema**, and code re-checks it: real dates, bounded lengths, Aadhaar numbers removed.
3. **The nurse checks** a hospital-style summary (℞ table with 1-0-1 dosing) next to the original, then approves.
4. **The family** gets voice notes in Hindi, Tamil, Kannada or English, and a printable card with a QR code to join on WhatsApp.
5. **Check-ins on days 1, 3, 7 and 14.** Clinician-signed rules in code, never the AI, decide red, amber or green.
6. **The nurse dashboard** shows red first. A red case not called in 2 hours escalates.

## Safety model

- The AI only turns words into fields. Code makes every safety decision.
- Nothing reaches a family before a nurse approves.
- Everyone signs in before anything (deny by default); each hospital sees only its own rows.
- No Aadhaar numbers, no personal data in logs, keys server-side only.

## Tech

Next.js 16 · TypeScript · Tailwind 4 · Zod · Supabase (Postgres + Auth + RLS, Mumbai) · OpenAI (structured outputs) · Sarvam Vision / Saaras / Bulbul · Meta WhatsApp Cloud API · Wispr Flow · Vitest (260+ tests) · Docker.

## Develop

- `pnpm verify`: lint + typecheck + tests
- `pnpm build`: production build
- `pnpm admin`: create the hospital and staff logins (see GO_LIVE)
- `git config core.hooksPath .githooks`: commit hooks that block secrets and AI co-author lines

## Deploy
See [docs/DEPLOY.md](docs/DEPLOY.md): Vercel import, env vars, Meta webhook and Supabase redirect. Runs 24/7 with the daily reminder job; no ngrok.

## Docs

| File | What's in it |
|---|---|
| [docs/HANDOVER.md](docs/HANDOVER.md) | **Start here**: full context for a new chat or developer |
| [docs/PRD.md](docs/PRD.md) | Product requirements: features, diagrams, architecture, APIs |
| [docs/GO_LIVE.md](docs/GO_LIVE.md) | Real database, Google sign-in, staff logins, WhatsApp |
| [docs/TESTING_PART_A.md](docs/TESTING_PART_A.md) | 15-minute manual test script |
| [docs/DEVLOG.md](docs/DEVLOG.md) | Every change and decision, newest first |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Why things are the way they are |
| [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) | Risks and the control for each |
| [docs/AI_PRACTICES.md](docs/AI_PRACTICES.md) | AI, agent, voice and memory practices we follow |
| [docs/FILES.md](docs/FILES.md) | Every file and its owner |
| [docs/team/](docs/team/) | Work split: Part A (staff side), Part B (family side) |
