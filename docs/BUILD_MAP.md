# Build map

How Discharge-Saathi is put together: the parts, the files, the data, the order we build in, and who owns what. Read [SETUP.md](SETUP.md) first for accounts and keys.

## 1. What the MVP does

1. Staff bring in a discharge plan in one of three ways: upload a PDF, Word file or photo; import the day's discharge list from Excel or CSV; or dictate it through Wispr Flow.
2. Claude turns it into fixed fields. A nurse checks them next to the original and taps Approve.
3. The family gets a voice note in Hindi or Tamil, then a teach-back question.
4. Check-ins on days 3, 6, 9, 12 and 15 run from a button in the demo. The family replies by voice and photo.
5. Plain code applies the surgeon's signed rules and marks the patient red, amber or green.
6. The family can ask questions. Care questions are answered from the plan; money questions from the cited benefits table.
7. The nurse dashboard lists red cases first. A red case nobody handles within 2 hours escalates.

**Not in the MVP:** phone calls, a real scheduler, ABDM, links to hospital software, dialects beyond Hindi and Tamil.

## 2. Architecture

```mermaid
flowchart LR
  subgraph Staff["Staff (browser)"]
    I[Intake screen]
    C[Confirm screen]
    D[Nurse dashboard]
  end
  subgraph Family
    WA[WhatsApp]
    WC[Web chat screen]
  end
  subgraph App["Next.js app on Vercel"]
    API[API routes]
    EX[Plan extraction<br/>Claude + Zod]
    SP[Simplify + translate<br/>Claude]
    RE[Rules engine<br/>plain TypeScript]
    BL[Benefits lookup]
    CH[Channel adapter]
  end
  subgraph Services
    CL[Anthropic Claude]
    SV[Sarvam STT + TTS]
    SB[(Supabase<br/>Postgres + Storage)]
  end
  I --> API --> EX --> CL
  C --> API --> SP --> CL
  SP --> SV
  API <--> SB
  CH <--> WA
  CH <--> WC
  CH --> SV
  CH --> RE --> D
  CH --> BL
```

**Rule of the architecture:** the AI only turns words into fields and turns the approved plan into simple speech. Code decides red, amber or green. Benefit answers come from a fixed table, never from the model.

## 3. One check-in, end to end

```mermaid
sequenceDiagram
  participant N as Nurse
  participant App
  participant S as Sarvam
  participant F as Family
  N->>App: Trigger day-3 check-in (demo button)
  App->>S: TTS: "Aaj bukhaar hai? Tanke se paani?"
  App->>F: Voice note
  F->>App: Voice reply + wound photo
  App->>S: STT, code-mix mode
  App->>App: Claude extracts fever=yes, discharge=yes, pain=missing
  App->>F: "Dard kitna hai, 0 se 10?"
  F->>App: "Saat"
  App->>F: "Aapne dard 7 bataya, sahi?"
  App->>App: Rules engine: fever + discharge = RED (rule R1)
  App->>F: "Nurse aapko 2 ghante mein phone karegi..."
  App->>N: Red row on dashboard with words, rule, photo
```

## 4. Patient states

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

## 5. Data model (Supabase)

```mermaid
erDiagram
  patients ||--o{ plans : has
  patients ||--o{ messages : has
  patients ||--o{ checkins : has
  patients ||--o{ flags : has
  patients ||--|| consents : gives
  patients {
    uuid id
    text display_name
    text phone_e164
    text language
    text procedure
    date discharge_date
    text status
  }
  plans {
    uuid id
    uuid patient_id
    text source "upload | excel | dictation"
    text raw_text
    jsonb fields
    text home_plan
    uuid approved_by
    timestamptz approved_at
  }
  messages {
    uuid id
    uuid patient_id
    text direction "in | out"
    text channel "whatsapp | web"
    text text
    text transcript
    text audio_path
    real stt_confidence
  }
  checkins {
    uuid id
    uuid patient_id
    int day
    jsonb answers
    text level "green | amber | red"
  }
  flags {
    uuid id
    uuid patient_id
    text level
    text rule_id
    jsonb evidence
    timestamptz called_at
    timestamptz escalated_at
  }
  consents {
    uuid patient_id
    text method
    timestamptz given_at
  }
```

Row-level security is on for every table: only signed-in staff can read, and the family endpoints use server code only. Audio and photos go in a private storage bucket and are deleted after 30 days.

## 6. Files

```text
discharge-saathi/
├─ app/
│  ├─ (staff)/
│  │  ├─ intake/page.tsx              upload, Excel import, dictation box
│  │  ├─ confirm/[patientId]/page.tsx fields next to the original, Approve
│  │  └─ dashboard/page.tsx           red first, Called button, escalations
│  ├─ family/[patientId]/page.tsx     WhatsApp-style web chat (demo channel)
│  ├─ login/page.tsx                  staff sign-in
│  └─ api/
│     ├─ intake/upload/route.ts
│     ├─ intake/excel/route.ts
│     ├─ intake/dictation/route.ts
│     ├─ plans/[id]/approve/route.ts
│     ├─ checkins/[patientId]/trigger/route.ts
│     ├─ family/[patientId]/message/route.ts   web chat inbound
│     ├─ whatsapp/webhook/route.ts             GET verify, POST inbound (signature checked)
│     └─ flags/[id]/called/route.ts
├─ lib/
│  ├─ config/env.ts            validates every env var with Zod at startup
│  ├─ ai/schemas.ts            Zod: PlanFields, CheckinAnswers, QuestionIntent
│  ├─ ai/extract-plan.ts       document or dictation → PlanFields
│  ├─ ai/simplify-plan.ts      PlanFields → home plan in the family's language
│  ├─ ai/extract-answer.ts     transcript → CheckinAnswers or a question
│  ├─ speech/stt.ts            Sarvam Saaras, code-mix mode
│  ├─ speech/tts.ts            Sarvam Bulbul, cached per sentence
│  ├─ intake/parse-pdf.ts · parse-docx.ts · parse-excel.ts
│  ├─ triage/rules-engine.ts   pure functions, fully unit-tested
│  ├─ triage/emergency.ts      emergency words → instant red
│  ├─ benefits/lookup.ts       intent → cited answer, or helpline
│  ├─ channels/types.ts · whatsapp.ts · web.ts
│  ├─ escalation.ts            red not called in 2 hours → escalate
│  ├─ db/client.ts · queries.ts
│  └─ demo/fixtures.ts · canned.ts   seeded patients, recorded replies
├─ content/
│  ├─ templates/c-section.yaml        surgeon-signed home plan template
│  ├─ rules/c-section.yaml            R1 fever+discharge=red, R2 pain≥7=red …
│  ├─ benefits/benefits.json          10 cited rules, hi + ta answers, source URL
│  └─ synonyms/symptoms.json          bukhaar, taap, kaichal = fever …
├─ supabase/
│  ├─ migrations/0001_init.sql        tables, RLS, storage bucket
│  └─ seed.sql                        demo patients (made up)
├─ tests/
│  ├─ unit/rules-engine.test.ts · emergency.test.ts · benefits.test.ts · schemas.test.ts
│  ├─ eval/triage-eval.ts             40 recorded replies → % correct (target ≥ 90%)
│  ├─ fixtures/audio/*.wav · sample-discharge.pdf · discharge-list.xlsx
│  └─ e2e/demo-flow.spec.ts           Playwright: intake → approve → check-in → red row
├─ docs/
│  ├─ SETUP.md · BUILD_MAP.md · DECISIONS.md · DEMO_SCRIPT.md
│  └─ LAUNCH.md                       ship-ready checklist
├─ .github/
│  ├─ workflows/ci.yml                lint, typecheck, unit tests on every PR
│  ├─ pull_request_template.md
│  └─ CODEOWNERS
├─ .env.example · .gitignore · .editorconfig · .prettierrc
├─ eslint.config.mjs · tsconfig.json (strict) · vitest.config.ts · playwright.config.ts
├─ package.json · pnpm-lock.yaml
└─ README.md
```

## 7. API routes

| Route | Method | Who calls it | What it does |
|---|---|---|---|
| `/api/intake/upload` | POST | Staff | Takes a PDF, DOCX or image, extracts text, creates a draft plan |
| `/api/intake/excel` | POST | Staff | Takes XLSX or CSV, creates one patient per row |
| `/api/intake/dictation` | POST | Staff | Takes dictated text, creates a draft plan |
| `/api/plans/[id]/approve` | POST | Nurse | Locks the fields, builds the home plan, sends the welcome note |
| `/api/checkins/[patientId]/trigger` | POST | Staff (demo button) | Sends the check-in for a given day |
| `/api/family/[patientId]/message` | POST | Web chat | Voice or text in, reply out |
| `/api/whatsapp/webhook` | GET, POST | Meta | Verifies the webhook; receives voice notes and photos |
| `/api/flags/[id]/called` | POST | Nurse | Marks a red case handled |

## 8. Build order and owners

A = lead, B = teammate. Each step is one pull request.

> **Updated 30 Nov 2026:** steps 0–2 are done and step 3 is partly done (dictation). The remaining work is split by side, so each person owns separate files: **A** = steps 3, 6, 8 (intake, dashboard, demo/eval); **B** = steps 4, 5, 7 (approve, family chat, WhatsApp). The current split, file ownership and contracts are in [PRD.md §13](PRD.md#13-work-split-two-people-two-parts); the briefs are [team/PART_A_LEAD.md](team/PART_A_LEAD.md) and [team/PART_B_TEAMMATE.md](team/PART_B_TEAMMATE.md). The table below is the original plan.

| # | Step | Owner | Done when |
|---|---|---|---|
| 0 | Scaffold: Next.js, TypeScript strict, ESLint, Prettier, Vitest, CI, env validation | A | CI is green on an empty app |
| 1 | Database migration, RLS, seed data, staff login | B | Seeded patients show on a page |
| 2 | Rules engine, emergency words, benefits lookup, with unit tests | A | Tests pass for every rule |
| 3 | Intake: upload, Excel, dictation → Claude → draft fields | A | The sample PDF becomes correct fields |
| 4 | Confirm screen and home plan in Hindi and Tamil | B | Approve produces a 60-second voice note |
| 5 | Web chat: voice in, STT, answer extraction, read-back, replies | B | A recorded reply produces the right level |
| 6 | Nurse dashboard and escalation | A | A red reply shows within 5 seconds |
| 7 | WhatsApp channel (2-hour limit) | B | A voice note arrives on a test phone |
| 8 | Demo mode, triage eval, Playwright smoke test | A | Runs with no keys; eval at 90% or better |
| 9 | Deploy to Vercel, record backup video, write submission | Both | The live link works on venue wifi |

## 9. Standards we follow

- **Branches:** `main` is protected. Work goes on `feat/…`, `fix/…`, `docs/…` branches, merged by pull request with one review from the other person.
- **Commits:** Conventional Commits (`feat: add rules engine`). Authored by you two only, with no co-author or "generated with" lines.
- **Code:** TypeScript strict, no `any`. Zod validates every input from outside: requests, AI output, env vars, Excel rows.
- **Secrets:** only in `.env.local` and Vercel. CI checks for leaked keys.
- **Tests:** the rules engine, emergency words and benefits lookup are fully unit-tested, because they make the safety decisions. One end-to-end test covers the demo path.
- **Safety:** nothing reaches a family before a nurse approves. The model never decides red. Every benefit answer carries its source.
- **Privacy:** made-up patients only in the demo. Consent is recorded. Audio and photos are deleted after 30 days. Data stays in Supabase's Mumbai region.
- **Errors:** every failed AI, speech or WhatsApp call falls back to a safe message and an amber flag. Nothing fails silently.

## 10. Open decision

Round 2 gives every team the same problem statement. Read it before step 3. If it isn't about health or access, keep steps 0–2 and 5–6 (intake, read-back, rules, dashboard) and change the content files to fit it.
