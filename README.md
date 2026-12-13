
# Discharge-Saathi

**The doctor speaks once. The family hears the care plan in their own language. The nurse sees only the patients who need a call.**

A voice-first discharge and follow-up assistant for Indian hospitals, for **every patient going home**: fever, malaria, dengue, stitches, surgery, serious injury or pregnancy, and for whoever cares for them at home. It reads the discharge summary aloud in their language, sends medicine and doctor-visit reminders, and checks in by voice on WhatsApp. Built for the Scaler × Wispr Flow *India Runs on Voice* hackathon.

🌐 **Live Link:** ([Vercel deploy](https://discharge-saathi-iota.vercel.app/)) · 📊 **Pitch deck:** [deck/Discharge-Saathi-deck.pdf](deck/Discharge-Saathi-deck.pdf) · 🧪 **Test files:** [samples/](samples/README.md) · 🚀 **Demo Video Link:** [Watch on youtube](https://youtu.be/nUuuAEDktqE) · 🎬 **Motion demo (1:21):** [▶ watch](https://discharge-saathi-iota.vercel.app/media/discharge-saathi-motion.mp4)

[![Discharge-Saathi in 81 seconds: every discharge, read aloud and followed up in Hindi, Tamil, Kannada and English](media/discharge-saathi-motion-poster.jpg)](https://discharge-saathi-iota.vercel.app/media/discharge-saathi-motion.mp4)

*81-second motion demo (1:21): dengue, malaria, stitches, surgery and pregnancy, each followed up on WhatsApp with a real Sarvam voice note in the patient's language. Click to play.*

## 🔑 Demo logins for judges

> ⚠️ **Demo only.** These are not real people or real emails, just demo accounts made for judging. Please don't enter real patient data.

On a demo-mode deployment (`DEMO_MODE=true`, or `docker compose up`: made-up patients, no keys needed) the sign-in form is **already filled in with the demo doctor**: just press **Sign in**. For the nurse, click the nurse email in the small note above the form. These logins do **not** work on the live site, which runs on the real database: there the form starts empty and staff use their own accounts.

| Role | Email | Password | Can do |
|---|---|---|---|
| Doctor + admin | `demo.doctor@example.com` | `Saathi-Doctor-HKJvdS` | Everything: new discharge, approve and print the report with its QR, dashboard |
| Nurse | `demo.nurse@example.com` | `Saathi-Nurse-p9Cieu` | Dashboard, red cases, Mark called, check-ins, approve, card |

## 🧪 Try it in 3 minutes

### 1. Dictate with Wispr Flow (hands-free)
Sign in → **New discharge**. The voice box is already selected, and a green "Voice dictation detected" badge appears when Wispr Flow types into it. Hold your Wispr Flow key and read one of these out loud. **End with "create draft", "submit", "done" or "bas"**: the form fills itself and submits, no clicking.

**English**
> Ramesh Kumar, phone 98765 43210, Hindi, discharged today after dengue. Paracetamol 650 one-one-one for five days, ORS three times a day, Pantoprazole 40 every morning for five days. Warning signs: bleeding gums, vomiting, severe stomach pain. Platelet test after three days, review on 6 December with Dr Anjali Rao. Create draft.

**Hinglish**
> Sunita Yadav, 91234 56780, Hindi, aaj malaria se discharge hua. Malaria ki dawa teen din, poora course zaroor khatam karna. Paracetamol 650 bukhar ho to. Bukhar wapas aaye to turant aayein. Ek hafte baad review. Bas.

**Tamil patient after surgery, English dictation**
> Meenakshi Iyer, phone 99401 23456, Tamil, discharged on 27 November after knee replacement surgery. Cefuroxime 500 one-zero-one for five days, Pantoprazole 40 before breakfast for five days, physiotherapy twice a day. Come back for fever, wound redness or calf swelling. Stitch removal on 4 December. Done.

No Wispr Flow? Click **Use sample**, or type the text and press **Ctrl + Enter**.

### 2. Upload a discharge document
**New discharge → Upload**, then pick a file from [`samples/`](samples/):

| File | What it shows |
|---|---|
| [`samples/discharge-summary-english.pdf`](samples/discharge-summary-english.pdf) | Printed English summary |
| [`samples/discharge-summary-english-photo.jpg`](samples/discharge-summary-english-photo.jpg) | Phone photo of the same paper |
| [`samples/discharge-summary-hindi.pdf`](samples/discharge-summary-hindi.pdf) | Hindi (Devanagari) summary, read by Sarvam |
| [`samples/discharge-summary-hindi-photo.jpg`](samples/discharge-summary-hindi-photo.jpg) | Phone photo of the Hindi paper |
| [`samples/discharge-summary-english.docx`](samples/discharge-summary-english.docx) | Word document |
| [`samples/discharge-list.xlsx`](samples/discharge-list.xlsx) / [`.csv`](samples/discharge-list.csv) | **Excel list** (New discharge → Excel list): 5 patients at once, last row is rejected on purpose |

All names, numbers and dates in these files are made up.

More samples, one per kind of care: dengue (Hindi), malaria, appendix surgery, femur fracture, pregnancy at 32 weeks (Kannada). See [samples/README.md](samples/README.md).

### 3. Review → approve → card
The draft opens as a hospital-style discharge summary (℞ table with 1-0-1 dosing). Click **Approve & print report**: the plan is approved and the report prints with a WhatsApp QR on it (one paper for the family). The QR opens WhatsApp with the join code typed in.

### 4. On WhatsApp
Each patient gets **check-in questions for their own condition** (a dengue patient is asked about bleeding gums and vomiting, a fracture patient about numbness and swelling, a pregnancy about the baby's movement). Medicine reminders arrive at each time of day with **Taken / Not taken** buttons. Say or type **"doctor se milna hai"** to book a follow-up slot. Anytime, send **SUMMARY** to hear the discharge summary read aloud in your language, or **LANGUAGE** (or just "Tamil", "ಕನ್ನಡ") to switch language mid-conversation.

### 5. Dashboard
Red cases come first: call the family, then **Mark called**. Click a patient for the full history: pinned conditions and allergies, recovery wave, medicines, booked visits, and **nurse voice notes** that become a printable report.

## System design

```mermaid
flowchart LR
  subgraph Hospital
    D["👩‍⚕️ Doctor<br/>speaks via Wispr Flow"]
    N["🧑‍⚕️ Nurse<br/>approves, red first"]
  end
  subgraph App["Discharge-Saathi · Next.js on Docker / Vercel"]
    G["Login gate<br/>staff only, deny by default"]
    X["AI → strict form<br/>checked in code"]
    R["Rules in code<br/>clinician-signed"]
    A["WhatsApp voice agent<br/>check-ins + reminders"]
    C["Daily job 09:00 IST<br/>day 1·3·7·14, medicines, visit"]
  end
  DB[("Supabase Postgres<br/>Mumbai, per-hospital RLS")]
  O["OpenAI<br/>plan + answer extraction"]
  S["Sarvam<br/>OCR · speech-to-text · voice"]
  W["Meta WhatsApp<br/>Cloud API"]
  T["Twilio SMS<br/>emergency fallback"]
  F["👪 Family<br/>WhatsApp, 4 languages"]

  D --> G --> X --> O
  X --> S
  X --> DB
  N --> G
  DB --> N
  C --> A
  A --> S
  A --> W --> F
  F --> W --> A
  A --> R --> DB
  R -- red --> T
```

## Patient journey

```mermaid
sequenceDiagram
  autonumber
  actor Doc as Doctor
  participant App as Discharge-Saathi
  actor Nurse
  actor Fam as Family (WhatsApp)
  Doc->>App: Speaks the plan once (Wispr Flow), or uploads a photo / PDF
  App->>App: AI fills a strict form, code checks it
  Nurse->>App: Reviews the 1-0-1 medicine table, approves
  App-->>Nurse: Printable card with QR code
  Fam->>App: Scans QR → "START code" → taps Send
  App-->>Fam: Welcome + medicine table + voice check-in
  loop Every day at 09:00
    App-->>Fam: Medicines today · check-ins on the illness's days · doctor-visit reminder
  end
  Fam->>App: Replies by voice ("fever since yesterday…")
  App->>App: Speech-to-text → answers → signed rules decide red / amber / green
  App-->>Fam: Red: call 108 / come now (SMS if WhatsApp fails)
  App-->>Nurse: Red card on top of the dashboard → Mark called
```

## Tech and tools

| Layer | What we use | Why |
|---|---|---|
| Voice input | **Wispr Flow** | Doctor speaks; the form fills itself, hands-free |
| App (frontend + backend) | **Next.js 16** (App Router), **TypeScript**, **Tailwind 4** | One codebase, server-only secrets |
| Validation | **Zod 4** | Every AI output and request is checked in code |
| Database + login | **Supabase** (Postgres, Auth with Google, row-level security, Mumbai) | Each hospital sees only its own rows; data stays in India |
| AI extraction | **OpenAI** (structured outputs, `gpt-5.4-mini`) | Words → strict plan and answer fields, never decisions |
| Indian languages | **Sarvam** Document AI (OCR), **Saaras** (speech-to-text), **Bulbul** (voice) | Reads Hindi photos, understands and speaks Hindi, Tamil, Kannada, English |
| Messaging | **Meta WhatsApp Cloud API** | Where Indian families already are |
| Emergency fallback | **Twilio SMS** | Red alerts still go out if WhatsApp fails |
| Scheduling | **Vercel Cron** (`/api/cron/checkins`) | Daily check-ins, medicine and visit reminders |
| Files | `mammoth` (Word), `read-excel-file` (Excel), `qrcode` (card) | Upload and import any discharge format |
| Quality | **Vitest** (278 tests), ESLint, strict TypeScript, git hooks that block secrets | Safety rules are tested |
| Ship | **Docker** (one command), **Vercel**, **ngrok** for local webhooks | Judges run it with zero keys in demo mode |

## Run it in one command

```bash
docker compose up --build
```

Open **http://localhost:3000** → **Sign in** (the demo doctor login is already filled in) → **Sign in**.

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
| `OPENAI_MODEL` | Model name (default `gpt-5.4-mini`; gpt-5-mini was retired) | — | no |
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
5. **Check-ins on days set by the illness** (dengue days 1, 2, 3, 5, 7; fracture 1, 2, 3, 6, 9, 14; surgery and C-section 1, 3, 6, 9, 12, 15; short fevers the day after the course ends and 3 days later), plus daily medicine reminders and a reminder the day before the doctor visit. Clinician rules in code, never the AI, decide red, amber or green. All rulebooks are drafts until a doctor signs them.
6. **The nurse dashboard** shows red first. A red case not called in 2 hours escalates.

## Safety model

- The AI only turns words into fields. Code makes every safety decision.
- Nothing reaches a family before a nurse approves.
- Everyone signs in before anything (deny by default); each hospital sees only its own rows.
- No Aadhaar numbers, no personal data in logs, keys server-side only.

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
