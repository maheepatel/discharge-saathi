# Discharge-Saathi: Product Requirements Document

| | |
|---|---|
| Version | 1.0, 30 November 2026 |
| Status | Build in progress (steps 0–1 done, step 3 partly done) |
| Event | Scaler × Wispr Flow "India Runs on Voice", Round 2 |
| Team | Person A (lead) and Person B (teammate). Only these two commit to the repo. |
| Read with | [team/PART_A_LEAD.md](team/PART_A_LEAD.md), [team/PART_B_TEAMMATE.md](team/PART_B_TEAMMATE.md), [FILES.md](FILES.md), [BUILD_MAP.md](BUILD_MAP.md), [ENGINEERING.md](ENGINEERING.md), [THREAT_MODEL.md](THREAT_MODEL.md), [DECISIONS.md](DECISIONS.md), [QA_CHECKLIST.md](QA_CHECKLIST.md) |

---

## 1. Summary

**One line:** a voice-first follow-up assistant that walks families through post-discharge recovery in Hindi and Tamil and alerts the ward nurse the moment something looks wrong.

Discharge-Saathi turns a hospital discharge summary into a nurse-approved care plan. The family hears it as WhatsApp voice notes in Hindi, Tamil, Kannada or English, answers voice check-ins on days set by the illness (dengue days 1, 2, 3, 5, 7; surgery days 1, 3, 6, 9, 12, 15), and gets warning signs flagged red, amber or green by rules the surgeon signed. Nurses see red cases first.

We start with one procedure, the C-section, because it is common, has clear warning signs (fever, wound discharge, bleeding, pain) and a defined follow-up window.

## 2. Problem

- Families leave with an English discharge summary many of them can't read.
- Warning signs are explained once, at a busy moment, and forgotten.
- Wards have no time to phone every discharged patient. Problems are found late, often at an emergency visit or readmission.
- Families also get billed for things PM-JAY already covers, because they don't know the rules.

## 3. Users

| User | What they need | Where they use it |
|---|---|---|
| Ward nurse | Approve plans fast; see only the patients who need a call | Staff web app (laptop or tablet) |
| Doctor | Dictate the plan once, in their own words | Wispr Flow into the intake screen |
| Family member (usually husband or mother-in-law) | Understand the plan in their language; know when to come back | WhatsApp voice notes, or the web chat in the demo |
| Ward lead | Know nothing slipped through | Dashboard and escalation |

**Personas for the demo:** Sister Demo (Ward 4 nurse); Asha K. (demo), 28, first C-section, family speaks Hindi; Meena R. (demo), Tamil-speaking family. All demo people are made up.

## 4. Goals and non-goals

### Goals (MVP)
1. A plan goes from document or dictation to an approved, translated voice note in under 3 minutes of nurse time.
2. Families understand it: the teach-back question passes on the first or second try.
3. Every red answer shows on the dashboard within 5 seconds and escalates after 2 hours if nobody calls.
4. The model never makes a safety decision: rules are code, signed by a clinician.
5. Runs with no keys (DEMO_MODE) so judges can always see it working.

### Non-goals (MVP)
Phone calls, a real scheduler, ABDM integration, links to hospital software (HIS), dialects beyond Hindi and Tamil, more procedures than C-section, payments.

## 5. Success metrics

| Metric | Target | How we measure |
|---|---|---|
| Triage accuracy on 40 recorded replies | ≥ 90% correct level | `tests/eval/triage-eval.ts` |
| Red shown on dashboard | ≤ 5 s after the reply | Playwright E2E timing |
| Nurse time per plan | ≤ 3 min | Demo stopwatch |
| Extraction accuracy on the sample PDF | All medicines and doses correct | Manual check + fixture test |
| Funnel | plan created → approved → welcome heard → teach-back passed → check-in answered | `audit_log` events |

## 6. Scope: features and acceptance criteria

Status: ✅ done · 🟡 partly done · ⬜ not started. Owner: A or B (see §13).

### F1. Staff login and roles ✅ (A)
- Staff sign in with email and password (Supabase Auth). In DEMO_MODE a "Continue as demo nurse" button signs in to made-up data only.
- Every staff page and API route checks the session on the server. No session → `/login` (pages) or 401 (API). Wrong role → 403.
- **Done when:** an unauthenticated request to any staff route is refused, which is unit-tested and checked in the browser.

### F2. Intake 🟡 (A)
- **Dictation / paste ✅:** name, family WhatsApp number, language, discharge date and text → draft plan.
- **Upload ⬜:** PDF, DOCX, JPG/PNG/WEBP photo of the summary, up to 10 MB. Checked by magic bytes, not just the extension.
- **Photo OCR ⬜:** photos and handwritten or Hindi/Tamil pages go through Sarvam Vision (Document AI) first, then Claude structures the text (see §10). Typed English PDFs go straight to Claude.
- **Excel / CSV import ⬜:** the day's discharge list, one draft per row, each row validated with Zod. A bad row is reported and the rest are kept.
- Aadhaar-shaped numbers are removed before anything is stored or sent to an AI.
- **Done when:** the sample PDF and a phone photo of it both produce correct fields.

### F3. Plan extraction (AI) ✅ (A)
- Claude (`claude-opus-5-5`) fills a strict `PlanFields` schema: procedure, medicines (name, dose, frequency, days), wound care, warning signs, activity, follow-up date and who to see, notes, and a list of uncertain fields.
- Code re-checks the output: real dates only, bounded lengths, durations of 1–365 days, Aadhaar stripped.
- A refusal, a response cut off at `max_tokens`, invalid output or an API error creates an empty draft with the reason shown, never a guess.
- **Done when:** the unit tests pass (they do) and a live key run is checked on the sample.

### F4. Confirm and approve ⬜ (B)
- The nurse sees the extracted fields next to the original. Uncertain fields are highlighted. She can edit any field.
- "Approve" locks the plan (`approved_by`, `approved_at`), writes `audit_log`, sets the patient to `approved`, then builds the home plan.
- **Done when:** approve works, a second approve is a no-op, and nothing can be sent for an unapproved plan (enforced in the send path, with a test).

### F5. Home plan in Hindi and Tamil + voice note ⬜ (B)
- Claude rewrites the approved fields into at most 8 short sentences in the family's language (native script), from the surgeon-signed template. It must not add medicines or advice.
- Code checks that every medicine in the home plan exists in the approved plan.
- Sarvam Bulbul (`bulbul:v4-flash`) turns it into audio: about a 60-second note, cached per sentence.
- Then one teach-back question ("Bukhaar aaye to kya karenge?"). Two failed attempts → `needs_explaining` and an amber flag.
- **Done when:** approving produces a playable Hindi note and a Tamil note.

### F6. Family channel: web chat (demo) ⬜ (B)
- `/family/[patientId]` is a WhatsApp-style chat page that works at 360 px width.
- Voice in (browser records WAV, ≤ 30 s), text in, photo in. Voice out (audio player) plus text.
- Access by a signed, expiring link token per patient. No family login.
- **Done when:** a recorded reply gets a voice answer and shows on the dashboard.

### F7. Check-ins and triage ⬜ (B for the conversation, A for the trigger)
- A demo button sends the day-3/6/9/12/15 check-in.
- The reply goes through: STT (Sarvam Saaras `codemix`, or Wispr for Hindi when available) → emergency-word check (`detectEmergency`) → Claude extracts `CheckinAnswers` → read-back of numbers ("Aapne dard 7 bataya, sahi?") → `triage()` rules engine → reply from approved templates.
- Missing required answers are asked once more. If still missing, the result is amber.
- Low STT confidence (< 0.6) → ask again (at most 2 retries) → amber.
- **Done when:** the 40-reply eval scores ≥ 90%.

### F8. Nurse dashboard and escalation ⬜ (A)
- Red first, then amber, then the rest. Each flag shows the family's words, the rule that fired and the photo.
- A "Called" button records `called_at` and `called_by`.
- A red flag not marked Called within 2 hours (2 minutes in demo) is escalated: `escalated_at` is set and the ward phone is alerted.
- The dashboard refreshes within 5 s (polling or Supabase Realtime).
- **Done when:** a red reply appears within 5 s and escalates on time.

### F9. Benefits Q&A ✅ logic / ⬜ wiring (B)
- Money questions are classified into a fixed intent list. The answer comes from `content/benefits/benefits.json` with its source; the fallback is the helpline (14555 for PM-JAY).
- **Done when:** "Hospital paise maang raha hai" returns the cited PM-JAY answer in Hindi.

### F10. WhatsApp channel ⬜ (B, 2-hour timebox)
- Meta Cloud API test number. Webhook GET verify; POST checks `X-Hub-Signature-256` over the raw body (done), answers 200 fast and dedupes on `message.id`.
- Voice notes are OGG/Opus → transcode to 16 kHz WAV for STT. Replies are sent as MP3 audio messages.
- **Done when:** a voice note sent from a test phone gets a reply. If it isn't working within 2 hours, we demo with web chat.

### F11. Demo mode, eval, E2E ⬜ (A)
- DEMO_MODE runs with no keys: seeded patients, keyword extraction, recorded replies.
- `tests/eval/triage-eval.ts`: 40 recorded replies → % correct.
- Playwright: login → intake → approve → check-in → red flag → Called.

### F12. Legal and trust 🟡 (A)
- `/privacy` and `/terms` stubs are live. Before any real patient, they need a real grievance email and a legal review.
- Consent is recorded at discharge (`consents` table). A STOP reply stops messages.

### F13. Website, family entry and identity ⬜ (A: public site + card, B: start page + join codes + routing)
- **Public site:** `/` explains the product, the safety model and the demo, with links to `/privacy`, `/terms`, contact and staff sign-in.
- **Discharge card:** after approval, the nurse prints a card with the hospital's WhatsApp number, a QR code for `/start/<code>`, the code in large type, and "Emergency: call 108".
- **Start page:** `/start/<code>` shows the hospital's name and a Hindi/Tamil explanation, plus an "Open WhatsApp" deep link with `START <code>`. No patient data. Invalid or expired codes show "Ask the ward desk for a new card".
- **Sender routing:** inbound WhatsApp goes through the flow in §8.4. Only verified contacts reach the family agent.
- **Done when:**
  - A new phone that sends `START <code>` becomes a contact and gets the welcome note.
  - A reused or expired code is refused.
  - A stranger's message gets the generic reply with no data.
  - A staff number is told to use the dashboard.

## 7. User flows

### 7.1 Whole journey

```mermaid
flowchart LR
  A[Doctor dictates<br/>or staff uploads] --> B[Claude extracts<br/>PlanFields]
  B --> C{Nurse reviews<br/>side by side}
  C -- edits + Approve --> D[Home plan in<br/>Hindi / Tamil]
  D --> E[Voice note +<br/>teach-back]
  E --> F[Check-ins<br/>days set by illness]
  F --> G[Rules engine<br/>red / amber / green]
  G -- red --> H[Dashboard top row<br/>nurse calls]
  H -- no call in 2 h --> I[Escalate to<br/>ward phone]
  G -- green --> J[Closed after day 14]
```

### 7.2 Intake and extraction (sequence)

```mermaid
sequenceDiagram
  participant S as Staff (browser)
  participant API as /api/intake/*
  participant OCR as Sarvam Vision (photos)
  participant CL as Claude
  participant DB as Supabase
  S->>API: dictation text / file / Excel
  API->>API: requireStaff, rateLimit, Zod, size + magic bytes
  API->>API: stripAadhaar
  alt photo or handwritten / Indic scan
    API->>OCR: Document AI parse job (async)
    OCR-->>API: markdown text
  end
  API->>CL: messages.parse(PlanFields schema)
  CL-->>API: parsed_output or refusal
  API->>API: sanitizePlanFields (dates, lengths, Aadhaar)
  API->>DB: insert patient (draft) + plan (unapproved)
  API-->>S: 201 {patientId, extracted, reason}
  S->>S: /confirm/[patientId]
```

### 7.3 One check-in, end to end

```mermaid
sequenceDiagram
  participant N as Nurse
  participant App
  participant S as Sarvam
  participant C as Claude
  participant F as Family
  N->>App: Trigger day-3 check-in (demo button)
  App->>S: TTS "Aaj bukhaar hai? Tanke se paani?"
  App->>F: Voice note
  F->>App: Voice reply + wound photo
  App->>S: STT (codemix)
  App->>App: detectEmergency(transcript)
  App->>C: extract CheckinAnswers (strict schema)
  App->>F: "Dard kitna hai, 0 se 10?"
  F->>App: "Saat"
  App->>F: "Aapne dard 7 bataya, sahi?"
  App->>App: triage() → RED (rule R1)
  App->>F: Template: "Nurse aapko 2 ghante mein phone karegi…"
  App->>N: Red row with words, rule, photo
```

### 7.4 Patient states

```mermaid
stateDiagram-v2
  [*] --> Draft: document or dictation in
  Draft --> Approved: nurse confirms
  Approved --> Onboarded: voice note sent, teach-back passed
  Approved --> NeedsExplaining: teach-back failed twice
  Onboarded --> Green: check-in fine
  Onboarded --> Amber: one symptom, unclear, or no reply
  Onboarded --> Red: rule fires or emergency word
  Red --> Called: nurse marks Called
  Red --> Escalated: no call in 2 hours
  Called --> Onboarded
  Green --> Closed: day 14 done
```

## 8. Architecture

### 8.1 System

```mermaid
flowchart LR
  subgraph Staff["Staff browser"]
    I[Intake]
    C[Confirm]
    D[Dashboard]
  end
  subgraph Family
    WA[WhatsApp]
    WC[Web chat]
  end
  subgraph App["Next.js 16 on Vercel (Mumbai)"]
    PX[proxy.ts<br/>session refresh]
    API[Route handlers<br/>withRoute + requireStaff]
    EX[extract-plan<br/>Claude + Zod]
    OC[ocr<br/>Sarvam Vision]
    SP[simplify-plan<br/>Claude]
    AN[extract-answer<br/>Claude]
    RE[rules engine<br/>plain TS]
    BL[benefits lookup]
    CH[channel adapter<br/>web / whatsapp]
    ESC[escalation]
  end
  subgraph Services
    CL[Anthropic Claude]
    SV[Sarvam: Saaras STT,<br/>Bulbul TTS, Vision OCR]
    WF[Wispr Flow API<br/>optional Hindi STT]
    SB[(Supabase Mumbai<br/>Postgres + Auth + Storage)]
    META[Meta WhatsApp<br/>Cloud API]
  end
  I --> API --> OC --> SV
  API --> EX --> CL
  C --> API --> SP --> CL
  SP --> SV
  CH <--> WA
  CH <--> WC
  CH --> SV
  CH --> WF
  CH --> AN --> CL
  AN --> RE --> D
  CH --> BL
  ESC --> D
  API <--> SB
  WA <--> META
```

**Rule of the architecture:** the AI turns words into fields and turns the approved plan into simple speech. Code decides red, amber or green. Benefit answers come from a fixed table.

### 8.2 Request pipeline (every API route)

```mermaid
flowchart LR
  R[Request] --> W[withRoute:<br/>requestId, catch-all]
  W --> A[requireStaff:<br/>401 / 403]
  A --> L[rateLimit:<br/>429]
  L --> P[parseJsonBody:<br/>415 / 413 / 400]
  P --> B[lib/ business logic]
  B --> O["201/200 JSON<br/>or {error, requestId}"]
```

### 8.3 Deployment

```mermaid
flowchart TB
  GH[GitHub private repo<br/>main protected] -- PR + green CI --> V[Vercel project<br/>region bom1 Mumbai]
  CI[GitHub Actions:<br/>lint, typecheck, test,<br/>audit, gitleaks, semgrep] --> GH
  V --> SB[(Supabase<br/>ap-south-1 Mumbai)]
  V --> AN[Anthropic API]
  V --> SV[Sarvam API]
  META[Meta webhook] --> V
```

### 8.4 Who is who: staff vs family

The two sides never share a door. **Staff work only in the signed-in web app.** **Families talk only to the WhatsApp agent** (or the web chat link in the demo). Nobody can become "staff" by sending a WhatsApp message.

| | Hospital side (staff) | Patient side (family) |
|---|---|---|
| Who | Doctor, nurse, admin | Patient and up to a few family contacts |
| Where | Web app: `/login`, `/intake`, `/confirm`, `/dashboard` | WhatsApp agent; `/family/<token>` web chat as backup |
| Identity | Supabase Auth email + password → row in `staff` (`hospital_id`, `role`) | Phone number in `patient_contacts`, added by a nurse or by a one-time join code |
| Proof | Session cookie, checked on the server every request (`requireStaff`) | WhatsApp sender number + Meta signature on the webhook; web chat uses a signed, expiring link token |
| Can do | Doctor: dictate, approve. Nurse: approve, call, mark Called. Admin: manage staff and rulebook (later). | Hear their own plan, answer check-ins, send photos, ask questions about their own case |
| Can never | Reach a family before approval | See any other patient, change the plan, or trigger staff actions |
| WhatsApp use | **Outbound only:** escalation alerts to the ward phone or the on-duty nurse (`staff.receives_escalations`). Inbound messages from a staff number get "Please use the dashboard" and no data. | Two-way |

**How an inbound WhatsApp message is routed:**

```mermaid
flowchart TD
  M[Inbound WhatsApp message] --> S{X-Hub-Signature-256<br/>valid?}
  S -- no --> R401[401, drop]
  S -- yes --> H{metadata.phone_number_id<br/>→ which hospital?}
  H -- unknown --> DROP[200, ignore, log count]
  H -- found --> D{message.id<br/>seen before?}
  D -- yes --> OK[200, skip duplicate]
  D -- no --> J{Text is START + join code?}
  J -- yes --> JC[Check code hash, expiry, attempts<br/>→ create patient_contact<br/>+ record WhatsApp opt-in]
  J -- no --> C{Sender in patient_contacts<br/>for this hospital?}
  C -- one patient --> FAM[Family agent:<br/>check-in / question / photo]
  C -- several patients --> ASK[Ask: which patient?<br/>buttons with first names]
  C -- none --> ST{Sender is a staff phone?}
  ST -- yes --> USE[Reply: please use the dashboard]
  ST -- no --> UNK[Reply: ask the ward desk for your card<br/>+ unmatched_senders row, no content stored]
```

**Why a phone number alone is not enough:** numbers get shared, recycled and SIM-swapped. So:
- A number is linked to a patient only by a nurse at discharge (the number typed on intake becomes the primary contact) or by the single-use join code on the discharge card.
- The agent only ever talks about that one patient's approved plan.
- The agent never asks for OTPs, money or Aadhaar (T10).
- Anything clinical still goes to a nurse, who calls back on the number the hospital has on file.

**Roles in code:** `requireStaff({ roles: ["nurse", "doctor"] })` on approve; `["nurse"]` on Called; all staff on intake and the dashboard. Family routes never call `requireStaff`. They check the link token or the webhook signature, then use the server-only admin client scoped to that one patient.

Schema for all of this: [`supabase/migrations/0002_identity_and_whatsapp.sql`](../supabase/migrations/0002_identity_and_whatsapp.sql), covering `patient_contacts`, `join_codes`, `unmatched_senders`, `hospitals.whatsapp_phone_number_id`, `staff.phone_e164` and the `audit_log` insert policy.

### 8.5 Do we build a website? Yes, a small one with three doors

The WhatsApp agent can't be the only entry point:
- **Meta requires opt-in** before a business can message someone first. Each family needs a way to say "yes, message me".
- **Families need to find the right number**, and it has to be the hospital's verified number, not a scammer's.
- **Judges, hospitals and staff need a page** to land on.

| Door | Path | For | What it does | Owner |
|---|---|---|---|---|
| 1. Public site | `/` (+ `/privacy`, `/terms`) | Hospitals, judges, the public | What it is, how it works, the safety model, a demo video, a contact link | A |
| 2. Family start page | `/start/<code>` (QR on the discharge card) | Families | Hospital name, how it works in Hindi/Tamil, a consent line and a **"Open WhatsApp"** button: `https://wa.me/<hospital number>?text=START%20<code>`. Backup link to the web chat. | B |
| 3. Staff portal | `/login` → `/dashboard` | Doctors, nurses | The existing staff app | A |

**The family journey:**

```mermaid
sequenceDiagram
  participant N as Nurse
  participant App
  participant F as Family phone
  participant WA as WhatsApp agent
  N->>App: Approve plan
  App->>App: Create join code (hash stored, 14-day expiry)
  App->>N: Printable discharge card with QR + code
  N->>F: Hands over the card
  F->>App: Scan QR → /start/K7P2QX (no patient data shown)
  F->>WA: Tap "Open WhatsApp" → sends "START K7P2QX"
  WA->>App: Webhook: code valid, phone matches or is new
  App->>App: patient_contacts row + whatsapp_opt_in_at
  App->>F: Welcome voice note + teach-back question
```

**Rules for the start page:**
- It shows **no patient data**, only the hospital's name and number.
- The code is random (8 characters, no look-alike letters), single-use, expires in 14 days, and allows 5 tries.
- Only its hash is stored.

## 9. Data model

```mermaid
erDiagram
  hospitals ||--o{ staff : employs
  hospitals ||--o{ patients : treats
  patients ||--o{ plans : has
  patients ||--o{ messages : has
  patients ||--o{ checkins : has
  patients ||--o{ flags : has
  patients ||--|| consents : gives
  checkins ||--o{ flags : raises
  hospitals ||--o{ audit_log : records
  patients ||--o{ patient_contacts : "reachable at"
  patients ||--o{ join_codes : "card codes"
  hospitals ||--o{ unmatched_senders : "unknown numbers"
  patient_contacts {
    uuid id
    uuid patient_id
    text phone_e164
    text relation
    timestamptz whatsapp_opt_in_at
    text verified_by "nurse | join_code"
    bool is_primary
  }
  join_codes {
    uuid id
    uuid patient_id
    text code_hash
    timestamptz expires_at
    timestamptz used_at
    int attempts
  }
  patients {
    uuid id
    uuid hospital_id
    text display_name
    text phone_e164
    text language "hi-IN | ta-IN"
    text procedure
    date discharge_date
    text status "draft | approved | onboarded | needs_explaining | closed"
  }
  plans {
    uuid id
    uuid patient_id
    text source "upload | excel | dictation"
    text raw_text
    jsonb fields "PlanFields"
    text home_plan
    text rulebook_version
    uuid approved_by
    timestamptz approved_at
  }
  messages {
    uuid id
    text direction "in | out"
    text channel "whatsapp | web"
    text external_id "unique, webhook dedupe"
    text transcript
    text audio_path
    text photo_path
    real stt_confidence
  }
  checkins {
    uuid id
    int day "1 | 3 | 7 | 14"
    jsonb answers "CheckinAnswers"
    int attempts
    text level "green | amber | red"
  }
  flags {
    uuid id
    text level "amber | red"
    text[] rule_ids
    jsonb evidence
    timestamptz called_at
    uuid called_by
    timestamptz escalated_at
  }
```

Source of truth: [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) and [`0002_identity_and_whatsapp.sql`](../supabase/migrations/0002_identity_and_whatsapp.sql) (0002 is not yet run against a live database; B runs `supabase db reset` first). RLS is on for every table, and staff see only their hospital's rows. Family endpoints use server code with the secret key, after their own checks. Media sits in the private `patient-media` bucket and is deleted after 30 days.

## 10. Sarvam Vision for document photos (researched 30 Nov 2026)

**What it is:** Sarvam **Document AI** (`doc_ai`), powered by **Sarvam Vision** (`sarvam-vision`, a 3B vision-language model). Operations: Parse (document → Markdown/HTML), Extract (→ JSON/CSV), Split, Classify.

| Item | What the docs say |
|---|---|
| Flow | Async job: upload → `POST /doc-ai/v1/job/parse` → poll status → get results / ZIP. No synchronous mode. |
| Auth | `api-subscription-key: <SARVAM_API_KEY>` (same key we already use) |
| Inputs | PDF, PNG, JPG/JPEG, TIFF, DOCX; ZIP of page images. Parse: up to 20 pages and 100 MiB per job |
| Languages | 23 (22 Indian + English), including `hi-IN`, `ta-IN`, `en-IN` |
| Handwriting | Listed as a use case, but accuracy is **not stated**. Test on real samples. |
| Output | Parse: Markdown or HTML plus page JSON. Extract: JSON |
| Price | Parse ₹0.50/page; Extract ₹1.00–2.50/page; ₹100 free credit at signup |
| Rate limits | 300 job submits/min; 6,000 status calls/min |
| Retention | Documents kept **8 days** on Sarvam's side; no override yet. Processing region and training use **not confirmed**. |
| SDK | npm `sarvamai` (official), or plain REST |

Sources: docs.sarvam.ai Document Intelligence overview, Sarvam Vision model page, languages-formats-limits, pricing, data-retention, SDKs pages.

**Decision (D8):** use Sarvam Vision as an **OCR pre-pass for photos and for Hindi/Tamil or handwritten scans**. Claude still does the structuring into `PlanFields`, and the nurse still checks every field. Typed English PDFs and DOCX go straight to Claude (one fewer hop, no 8-day third-party copy).
- **Why:** it is built for Indic scripts and costs ₹0.50 a page, and it uses the Sarvam key we already have. It also gives the demo a strong "made in India for India" story.
- **Guards:**
  - Behind `OCR_PROVIDER=sarvam|claude`; the default is `claude` until tested.
  - A 60 s overall timeout on job polling. On failure, fall back to Claude vision on the same image and add `ocr_fallback` to `notes`.
  - Demo data only until Sarvam confirms region and retention in writing (DPDP).
- **Install:** use REST with `fetch` first (no new dependency). Ask before adding `sarvamai`.

## 11. Tech stack: every tool we use

### 11.1 Runtime and framework
| Tool | Version | Why |
|---|---|---|
| Node.js | ≥ 20.18 (dev on 24) | Runtime |
| pnpm | 10.2 | Package manager, strict lockfile |
| Next.js (App Router, Turbopack) | 16.4 | Pages, route handlers, server actions, `proxy.ts` |
| React | 19.3 | UI |
| TypeScript | ~6.0 (pinned, D7) | `strict`, `noUncheckedIndexedAccess`, no `any` |
| Tailwind CSS | 4.3 (+ `@tailwindcss/postcss`) | Styling, tokens in `app/globals.css` |
| Zod | 4.6 | Validates every outside input: requests, AI output, env, Excel rows |

### 11.2 AI and speech
| Tool | Model / API | Used for |
|---|---|---|
| OpenAI (default, D10) | `OPENAI_MODEL` (default `gpt-5.4-mini`; gpt-5-mini was retired Dec 2026) via Chat Completions + strict `json_schema`, plain `fetch` | Plan extraction from text, photos and PDFs |
| Anthropic Claude (optional) | `claude-opus-5-5` via `@anthropic-ai/sdk` 1.14, `messages.parse` + `zodOutputFormat`, effort `medium`, `max_tokens` 16000 | Plan extraction, home-plan simplification, answer extraction, intent classification |
| Sarvam Saaras | `saaras:v3`, mode `codemix` | Speech-to-text (Hindi, Tamil, Hinglish) |
| Sarvam Bulbul | `bulbul:v4-flash`; voices `aparna_hi_customer`, `gokul_ta_narration` | Text-to-speech voice notes |
| Sarvam Vision (Document AI) | `sarvam-vision`, Parse | OCR of photos and Indic/handwritten pages (§10) |
| Wispr Flow app | Desktop + phone | Doctor dictation into the intake box; we also build by voice |
| Wispr Flow API (optional) | If access is granted | Hindi STT, with fallback to Sarvam (D4) |

### 11.3 Data, auth, hosting
| Tool | Used for |
|---|---|
| Supabase Postgres (Mumbai, ap-south-1) | Tables, RLS policies, audit log |
| Supabase Auth via `@supabase/ssr` 0.12 + `@supabase/supabase-js` 2.119 | Staff email/password login, cookie sessions |
| Supabase Storage (`patient-media`, private) | Audio, photos, uploads; signed URLs only |
| Vercel (Hobby, region bom1) | Hosting, env vars, preview deploys |
| Meta WhatsApp Cloud API (test number) | Real voice notes (optional) |
| Cloudflare Tunnel | Public URL for the webhook during development |

### 11.4 File parsing
| Tool | Used for |
|---|---|
| Claude native PDF/image input | Typed PDFs and photos (D3) |
| `mammoth` 1.13 | DOCX → text |
| `read-excel-file` 9.3 | XLSX discharge lists |
| ffmpeg (worker, later) | WhatsApp OGG/Opus → WAV (D6) |

### 11.5 Quality and security
| Tool | Used for |
|---|---|
| ESLint 9 + `eslint-config-next` 16.4 | Lint, React rules, `no-danger`, `no-explicit-any` |
| Prettier 3.10 | Formatting |
| Vitest 5.1 | Unit tests (111 passing today) |
| Playwright (to add, step 8) | E2E demo flow. **Ask before installing.** |
| GitHub Actions | CI: lint, typecheck, test, `pnpm audit --prod`, gitleaks, semgrep |
| Dependabot | Dependency updates |
| `server-only` | Build fails if secret-reading code reaches the browser |
| `.githooks/commit-msg` | Blocks AI co-author and "generated with" lines |
| Strict CSP + security headers | `next.config.ts` (T13) |

### 11.6 Our own building blocks (already in the repo)
| Module | What it gives you |
|---|---|
| `lib/http/errors.ts` | `HttpError`, `withRoute()` → `{error, requestId}`; generic 500 |
| `lib/http/parse-body.ts` | `parseJsonBody(req, StrictSchema, {maxBytes})`, streamed with a cap |
| `lib/http/rate-limit.ts` | `rateLimit("login" \| "ai" \| "upload" \| "webhook", key)` |
| `lib/http/require-staff.ts` | `requireStaff({roles?})` for routes; `getStaff()` |
| `lib/auth/guard.ts` | `requireStaffPage()` for pages |
| `lib/log.ts` | `log.info/warn/error(event, fields)`: PHI keys dropped, phones masked |
| `lib/ai/schemas.ts` | `PlanFieldsSchema`, `sanitizePlanFields`, `IntakeDictationSchema` |
| `lib/ai/extract-plan.ts` | `extractPlan(input, ctx)` for text / pdf / image |
| `lib/ai/quota.ts` | Per-hospital daily AI cap |
| `lib/triage/*` | `triage(rulebook, answers, opts)`, `detectEmergency(text)`, `parseRulebook` |
| `lib/benefits/lookup.ts` | `lookupBenefit(table, intent, lang)` |
| `lib/speech/router.ts` | `chooseSttProvider(lang, opts)` |
| `lib/channels/whatsapp-signature.ts` | `verifyWhatsAppSignature()` |
| `lib/intake/sanitize.ts` | `stripAadhaar`, `normalizeIndianPhone` |
| `lib/db/plans.ts`, `queries.ts` | `createDraft`, `getLatestPlan`, `listPatients`, `listOpenFlags` |
| `lib/demo/*` | Made-up fixtures and the in-memory demo store |

## 12. API contracts

All routes use `withRoute`. Errors are always `{ error: string, requestId: string, details?: {path, message}[] }`. Every response carries an `x-request-id` header.

| Route | Method | Auth | Body (Zod, strict) | Success | Owner | Status |
|---|---|---|---|---|---|---|
| `/api/intake/dictation` | POST | staff | `{displayName, phone, language, dischargeDate, text}` | 201 `{patientId, extracted, engine, reason}` | A | ✅ |
| `/api/intake/upload` | POST | staff | multipart: `file` + same patient fields | 201 same as dictation | A | ⬜ |
| `/api/intake/excel` | POST | staff | multipart: `file` (xlsx/csv) | 201 `{created: n, rejected: [{row, reason}]}` | A | ⬜ |
| `/api/plans/[id]/approve` | POST | nurse/doctor | `{fields: PlanFields}` (edited) | 200 `{patientId, homePlanReady}` | B | ⬜ |
| `/api/checkins/[patientId]/trigger` | POST | staff | `{day: 1\|3\|7\|14}` | 202 `{checkinId}` | A | ⬜ |
| `/api/family/[patientId]/message` | POST | link token | multipart: `audio?`, `photo?`, `text?`, `token` | 200 `{reply: {text, audioUrl}}` | B | ⬜ |
| `/api/whatsapp/webhook` | GET / POST | Meta signature | Meta payload | 200 fast | B | ⬜ |
| `/api/flags/[id]/called` | POST | nurse | `{}` | 200 | A | ⬜ |
| `/api/patients/[id]/join-code` | POST | nurse/doctor | `{}` | 201 `{code, expiresAt, startUrl}` (plan must be approved) | B | ⬜ |
| `/start/[code]` | GET (page) | public | none | Start page or "ask for a new card" | B | ⬜ |
| `/card/[patientId]` | GET (page) | staff | none | Printable discharge card with QR | A | ⬜ |

## 13. Work split: two people, two parts

The split follows the data flow so we rarely touch the same files. **Person A** owns staff-side input and output: intake, the dashboard, escalation, demo mode and tests. **Person B** owns the family side: approval, translation, speech, chat, check-in conversations and WhatsApp.

```mermaid
flowchart LR
  subgraph A["Part A: staff side (lead)"]
    A1[Upload + Sarvam Vision OCR]
    A2[Excel import]
    A3[Check-in trigger]
    A4[Dashboard flags + Called]
    A5[Escalation]
    A6[Demo mode, eval, Playwright]
    A7[Public site + discharge card with QR]
    A8[Staff escalation alerts]
  end
  subgraph B["Part B: family side (teammate)"]
    B1[Confirm edit + Approve]
    B2[Home plan hi/ta + TTS]
    B3[Teach-back]
    B4[Web chat + STT]
    B5[Answer extraction + triage wiring]
    B6[Benefits Q&A wiring]
    B7[WhatsApp channel + sender routing]
    B8[Join codes + /start page]
  end
  B5 -- writes checkins + flags --> A4
  A3 -- calls startCheckin --> B4
  A7 -- prints code from --> B8
  A8 -- sends through --> B7
```

### 13.1 File ownership

| Area | Owner | Files |
|---|---|---|
| Intake | A | `lib/intake/*`, `lib/ocr/*`, `app/api/intake/*`, `app/(staff)/intake/*` |
| Dashboard and flags | A | `app/(staff)/dashboard/*`, `app/api/flags/*`, `lib/escalation.ts`, `lib/db/queries.ts` |
| Check-in trigger | A | `app/api/checkins/*` |
| Public site and discharge card | A | `app/page.tsx`, `app/(staff)/card/[patientId]/*` (printable card with QR) |
| Staff alerts | A | `lib/escalation.ts` (calls B's `sendStaffAlert`) |
| Demo, eval, E2E | A | `lib/demo/canned.ts`, `tests/eval/*`, `tests/e2e/*`, `playwright.config.ts` |
| Confirm and approve | B | `app/(staff)/confirm/*`, `app/api/plans/*`, `lib/db/approve.ts` |
| AI for families | B | `lib/ai/simplify-plan.ts`, `lib/ai/extract-answer.ts`, `lib/ai/classify-question.ts` |
| Speech | B | `lib/speech/stt.ts`, `lib/speech/tts.ts` |
| Channels | B | `lib/channels/types.ts`, `web.ts`, `whatsapp.ts`, `send.ts`, `lib/checkins/conversation.ts` |
| Family UI and APIs | B | `app/family/*`, `app/start/*`, `app/api/family/*`, `app/api/whatsapp/*` |
| Family identity | B | `lib/identity/join-code.ts`, `lib/identity/resolve-sender.ts`, `lib/family/link-token.ts` |
| Content | B (A reviews) | `content/templates/*`, `content/synonyms/*` |
| **Shared: change only with the other's review** | both | `lib/ai/schemas.ts`, `lib/db/types.ts`, `lib/config/*`, `lib/http/*`, `supabase/migrations/*`, `content/rules/*`, `package.json` |

### 13.2 Contracts between the parts (agree before coding)

```ts
// lib/channels/types.ts (B creates; A calls)
export type OutboundMessage = { text: string; audioPath?: string };
export interface Channel {
  send(patientId: string, msg: OutboundMessage): Promise<{ externalId: string | null }>;
}
// lib/channels/send.ts (B): refuses unless the latest plan is approved (T5)
export function sendToFamily(staffOrSystem: SendContext, patientId: string, msg: OutboundMessage): Promise<void>;

// lib/checkins/conversation.ts (B); A's trigger route calls it
export function startCheckin(ctx: SendContext, patientId: string, day: 1 | 3 | 7 | 14): Promise<{ checkinId: string }>;

// lib/identity/join-code.ts (B); A's discharge card page calls it after approval
export function issueJoinCode(staff: StaffContext, patientId: string): Promise<{ code: string; expiresAt: string; startUrl: string }>;

// lib/channels/send.ts (B); A's escalation calls it. Text-only alert, no patient
// name: "Red flag, Ward 4, patient ****0001, rule R1. Open the dashboard."
export function sendStaffAlert(ctx: SendContext, staffUserId: string, text: string): Promise<void>;

// Flags (B writes them, A reads them): use the flags table shape in 0001_init.sql.
// evidence: { transcript_excerpt: string (≤ 200 chars), photo_path?: string, rule_reasons: string[] }
```

### 13.3 Branches: two part branches, merged later

```mermaid
gitGraph
  commit id: "9d85e75 initial"
  commit id: "team docs + 0002"
  branch part-a
  checkout main
  branch part-b
  checkout part-a
  commit id: "A: upload + OCR"
  commit id: "A: dashboard flags"
  checkout part-b
  commit id: "B: approve"
  commit id: "B: home plan + TTS"
  checkout part-a
  merge part-b id: "sync contracts (optional)"
  checkout main
  merge part-a
  merge part-b
  commit id: "release"
```

- **`part-a`** is Person A's branch and **`part-b`** is Person B's. Nobody pushes to `main` directly.
- Commit small and often on your own branch, and push at least every couple of hours so the other person can see progress.
- If you need something the other side has built (a contract, a shared file), pull their branch into yours: `git pull origin part-b` (or `part-a`). Don't copy files by hand.
- A **shared file** (§13.1) is changed by only one person at a time. Say so before you start, and push it straight away.
- **Merge day:**
  1. Each person runs `pnpm verify` and `pnpm build` and the full QA checklist on their branch.
  2. Open two PRs, `part-a → main` and `part-b → main`.
  3. Each person reviews the other's PR.
  4. Merge `part-a` first, then rebase or merge `part-b` on the new `main`, fix any conflicts, re-run verify, and merge.
  5. Then click through the full demo on `main`.

### 13.4 Timeline (today, deadline 30 Nov)

```mermaid
gantt
  dateFormat HH:mm
  axisFormat %H:%M
  section Part A
  Upload + Sarvam OCR        :a1, 10:00, 2h
  Excel import               :a2, after a1, 1h
  Dashboard flags + Called   :a3, after a2, 1h30m
  Check-in trigger + escalation :a4, after a3, 1h
  Demo mode + eval + E2E     :a5, after a4, 2h
  section Part B
  Confirm edit + Approve     :b1, 10:00, 1h30m
  Home plan + TTS + teach-back :b2, after b1, 2h
  Web chat + STT + triage    :b3, after b2, 2h30m
  Benefits wiring            :b4, after b3, 45m
  WhatsApp (timebox)         :b5, after b4, 2h
  section Both
  Deploy, video, submission  :c1, 19:00, 2h
```

## 14. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | Deny by default; RLS on every table; secrets only on the server (`server-only`); strict CSP; HMAC on webhooks; no Aadhaar; no PHI in logs |
| Privacy (DPDP) | Consent recorded; purpose limited to follow-up; media deleted at 30 days; data in India; made-up data in the demo |
| Reliability | Every AI, speech or WhatsApp failure → safe holding message + amber flag. Nothing fails silently. |
| Performance | API p95 < 800 ms excluding AI calls; extraction < 30 s; red on dashboard < 5 s; family page LCP < 2.5 s on a low-end Android |
| Cost | `max_tokens` on every call; per-hospital daily AI cap (`AI_DAILY_CALL_LIMIT`); Anthropic console spend limit; TTS cached per sentence |
| Accessibility | Keyboard reachable, labelled inputs, focus rings, contrast AA, `lang` on Hindi/Tamil text |
| Observability | `requestId` on every response and log line; JSON logs; no transcripts in error logs |

## 15. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Model misreads a medicine | Nurse approval, medicine names cross-checked against the approved plan, uncertain fields highlighted |
| Prompt injection in a document or reply | Strict schemas only; code triage; templates for family replies; `<source>` tags neutralised |
| STT mishears ("saat" vs "saath") | Number read-back, confidence threshold, at most 2 retries → amber |
| Sarvam Vision is weak on handwriting | Behind a flag; fall back to Claude vision; the nurse checks |
| Sarvam 8-day retention / unknown region | Demo data only until confirmed in writing |
| WhatsApp setup eats the day | 2-hour timebox; web chat is the demo channel |
| In-memory rate limit and quota on serverless | Fine for one instance; move to Postgres or Upstash after the hackathon |
| One person blocked on the other | Contracts in §13.2 agreed first; stub implementations allowed |

## 16. Open questions

1. Read the Round 2 problem statement. If it isn't about health or access, keep the pipeline and swap the content files (BUILD_MAP §10).
2. Does Sarvam confirm Document AI processing region and training policy?
3. Do we get Wispr Flow API access?
4. Who signs the real C-section rulebook (currently a DEMO)?

## 17. Glossary

| Term | Meaning |
|---|---|
| LSCS | Lower-segment caesarean section (C-section) |
| PM-JAY / Ayushman Bharat | Government health insurance scheme; helpline 14555 |
| Teach-back | Asking the family to say back what to do, to check understanding |
| Red / amber / green | Urgent call / needs a look / fine, decided by `triage()` |
| DEMO_MODE | Runs with made-up data and no paid API calls |
| PHI | Personal health information |
| DPDP | India's Digital Personal Data Protection Act, 2023 |
