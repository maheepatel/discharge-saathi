# Development log

Every change in order: what was built, why, and where to pick up. Add an entry with every push, so anyone can continue alone (in VS Code or here).

## Continue on your own (VS Code)

```powershell
git clone https://github.com/maheepatel/discharge-saathi.git
cd discharge-saathi
git checkout part-a        # Person A; Person B uses part-b
git config core.hooksPath .githooks
pnpm install
Copy-Item .env.example .env.local
pnpm dev                   # http://localhost:3000 → "Continue as demo nurse"
pnpm verify                # lint + typecheck + tests, before every push
pnpm build                 # production build, before every push
```

| Need to | Read |
|---|---|
| Know what the product is | [PRD.md](PRD.md) |
| Know your next task | [team/PART_A_LEAD.md](team/PART_A_LEAD.md) or [team/PART_B_TEAMMATE.md](team/PART_B_TEAMMATE.md), progress table at the bottom |
| Find a file | [FILES.md](FILES.md) |
| Follow the rules | [ENGINEERING.md](ENGINEERING.md), [AI_PRACTICES.md](AI_PRACTICES.md), [QA_CHECKLIST.md](QA_CHECKLIST.md) |
| Add keys | [SETUP.md](SETUP.md); keys only in `.env.local` |

**Rules that bite:** never commit `.env.local` or any key (the pre-commit hook blocks env files and key-shaped text; only `.env.example` with empty values is allowed); never push to `main`; no AI co-author lines (the hook blocks them); ask before adding a package; no PHI in logs; `stripAadhaar` on free text.

---

## Log (newest first)

### 2026-11-30 · `6b86168` Secrets guard, real hospital record, go-live kit (`part-a`)
- **Rule (from you): never push API keys or env files.**
  - Audited every branch and commit: the only env file ever committed is `.env.example`, and no key patterns exist anywhere in history.
  - New `.githooks/pre-commit` blocks `.env*` (except `.env.example`), credential files, key-shaped strings, and values in `.env.example`. Tested: a force-staged `.env.local` and a fake key were both refused.
- **Decision (D11):** move from demo to real. Demo mode stays for judges and tests; real mode uses Supabase logins with real emails, real hospital records and consenting real numbers.
  - Migration `0004_hospital_contact.sql`: the hospital's WhatsApp display number and city.
  - `lib/db/hospital.ts`: the summary and card now read the real hospital's name and WhatsApp number (in real mode, no more demo constants). The card refuses with 409 until the hospital has a WhatsApp number.
  - `scripts/admin.mjs` (no new packages): `hospital` / `staff` / `list` commands. Staff logins use real emails, and one-time passwords print only in your terminal.
  - `docs/GO_LIVE.md`: step-by-step Supabase (Mumbai), migrations 0001–0004, staff accounts, `DEMO_MODE=false`, safe real-data tests, and the Meta WhatsApp Cloud API setup.
- Not done yet in real mode: approve (B1), sending (B2/B5) and WhatsApp (B7) are Part B. Real mode is untested until the Supabase keys are in `.env.local`.

### 2026-11-30 · `0d0090b` A6 discharge card with QR (`part-a`)
- Added `qrcode` 1.5 (+ `@types/qrcode`) with your OK; audit clean. The QR is drawn on our server as a PNG data URL, never by an outside service.
- `/card/[patientId]` + `POST /api/patients/[id]/card`: approved patients only (409 otherwise), nurse or doctor.
  - Shows the QR to `/start/<code>`, the hospital WhatsApp number, `START <code>`, the language, warning signs, 108 / 14555 and the follow-up date.
  - **No name or plan on the card.** A new code voids the old unused one. A print stylesheet prints the card only.
- `lib/stubs/join-code.ts` + an `issueJoinCode` stub in `lib/stubs/part-b.ts`: 8 characters with no look-alike letters, only a peppered hash stored, 14-day expiry (3 tests). Part B replaces it in B8.
- "Print discharge card" button on approved summaries. Tests: 219.

### 2026-11-30 · `7c93580` A4 flags, A5 escalation, A6 public site, hospital-style summary (`part-a`)
- **Bug fixed:** seeded demo patients gave a 404 because they had no plan. They now have approved plans, and a patient without a plan shows a "No plan yet" card instead of a 404.
- **Discharge summary** redesigned like a hospital printout: patient block, ℞ table with **1-0-1** codes (`lib/text/dose-code.ts`, 20 tests), food column, duration, and a red "Return to hospital if" box. Stacked rows on phones.
- **A4:** red-first flag cards with the reason, the family's words, the rule and **Mark called** (idempotent). The dashboard refreshes every 5 s while visible.
- **A5:** escalation sweep every 30 s (`/api/escalation/run`); a red flag not called in 2 h (2 min in demo) gets an "Escalated" chip, and an alert goes through the `sendStaffAlert` stub.
- **A6:** public homepage: headline, a live-looking dashboard slice, 5 steps, safety, languages.
- **A7 (part):** demo replies (`lib/demo/canned.ts`) and the **Simulate family reply** demo tool (demo mode only), run through the real emergency check and rules. Each scenario is tested to give its expected level.
- `docs/TESTING_PART_A.md`: a 15-minute manual test script plus the Part A file list.
- Tests: 216 passing.

### 2026-11-30 · `d29f238` OpenAI provider, A1 complete, A2 Excel import, A3 check-in trigger (`part-a`)
- **OpenAI** is the default model (D10): `lib/ai/openai.ts` (Chat Completions, strict `json_schema`, `store: false`, plain `fetch`, 6 tests).
  - Settings: `OPENAI_MODEL` (default `gpt-5-mini`) and `LLM_PROVIDER` (`auto`/`openai`/`anthropic`).
  - The AI now runs in demo mode when a key is set (demo data is made up).
- **A1 complete, live-tested with your keys:**
  - Dictation → OpenAI gave 3/3 medicines with dose, timing and days, plus wound care, warning signs, activity and follow-up (about 15 s).
  - Photo → Sarvam Vision OCR → OpenAI was also correct; dd/mm/yyyy became an ISO date.
  - `OCR_PROVIDER=auto` uses Sarvam whenever its key is set (your `.env.local` was switched from `claude` to `auto`).
  - Medicine names lose "Tab/Cap/Syp/Inj".
- **A2 Excel/CSV import:** `POST /api/intake/excel` + the Excel tab on intake.
  - Columns are found by header name in any order.
  - Accepts Excel dates, dd/mm/yyyy and ISO dates, and language names in any script.
  - Rows are checked one by one; rejections name the column, never the value.
  - Duplicates and CSV formula injection are refused. Max 200 rows / 1 MB.
  - Drafts are batch-inserted (2 DB calls). Includes a template download. 10 tests; CSV + XLSX tested live.
- **A3 check-in trigger:** `POST /api/checkins/[patientId]/trigger` + a "Send day N" dashboard button, shown only when a check-in is due (IST days 1/3/7/14).
  - 409 if not approved or already sent, 404 for another hospital's patient. 11 tests.
  - ⚠️ It uses `lib/stubs/part-b.ts` until Part B's `startCheckin` lands: it records the check-in but sends nothing.
- Bug seen and fixed: a stale Turbopack module after editing files from the shell gave "createDraftsBatch is not a function". **Restart `pnpm dev` after adding exports from outside the editor.**
- Tests: 188 passing.

### 2026-11-30 · `d3c5a82` Languages, Wispr Flow autofill, responsive nav (`part-a`)
- **Languages:** Kannada (`kn-IN`) and English (`en-IN`) join Hindi and Tamil.
  - Shown everywhere from one table, `LANGUAGE_INFO` in `lib/config/constants.ts`.
  - DB constraint change in `supabase/migrations/0003_more_languages.sql`.
  - Benefits answers now also have English. Kannada falls back to English (`lookupBenefit` returns `language`) until a reviewed translation is added.
  - ⚠️ Sarvam TTS voices for Kannada and English are `null` in `SARVAM.speakers`. Pick valid `bulbul:v4` speaker IDs from docs.sarvam.ai before B2.
- **Wispr Flow:** the doctor dictates everything once into the plan box.
  - `lib/intake/patient-details.ts` (pure, keyless, 19 tests) fills the name, WhatsApp number, language and discharge date in the form as they speak.
  - Each filled field is tagged "from dictation". A field the nurse edits by hand is never overwritten.
  - The intake form now puts the plan first, with a Wispr Flow how-to panel.
  - Wispr Flow is a desktop/phone app that types into the focused box. There is no web SDK, so no code is needed beyond a good text box. The optional Wispr API (D4) is for Hindi STT later.
- **UI:**
  - The navbar is responsive: icons on phones, words from 640 px, and it never wraps.
  - The login page uses the same card system.
  - One `STEPS` order (Plan → Patient → Review → Approve) on every screen.
  - The dev-only Next.js corner badge is hidden (`devIndicators: false`).
- Tests: 160 passing.

### 2026-11-30 10:51 · `5127c4e` A1 upload + Sarvam Vision OCR, UI kit (`part-a`)
- `POST /api/intake/upload`: PDF, Word or photo.
  - Checked by magic bytes, with a 4 MB request cap (Vercel's limit is 4.5 MB).
  - Photos are shrunk to 2000 px JPEG in the browser first.
- `lib/ocr/sarvam-vision.ts`: Sarvam Document AI over REST (parse → status → results JSON), 60 s cap, never throws.
  - Any OCR failure → Claude reads the file directly, and the draft notes say so (`lib/intake/read-upload.ts`).
- DOCX via `mammoth`. Aadhaar is stripped before any AI call.
- Shared UI kit `app/components/ui.tsx` + `icons.tsx`; dashboard, intake and review redesigned to scan at a glance.
- `docs/AI_PRACTICES.md`: agent, context, memory, voice, OWASP and UI rules mapped to code.
- taste-skill reviewed, not installed: its Stop hook runs Node scripts (`SECURITY_REVIEW.md`).

### 2026-11-30 10:05 · `7c92d8c` Team split (`part-a`, `part-b`)
- PRD §8.4 (staff vs family identity, WhatsApp sender routing) and §8.5 (website: public site, `/start/<code>`, staff portal).
- Per-person briefs in `docs/team/`, the file index `docs/FILES.md`, and the branch plan (PRD §13.3).
- Migration `0002_identity_and_whatsapp.sql`: contacts, join codes, unmatched senders. **Not run yet.**

### 2026-11-30 08:46 · `9d85e75` Initial scaffold (`main`)
- Next.js 16 shell, 404/error pages, Tailwind v4, privacy/terms stubs.
- `lib/http`: `withRoute` (`{error, requestId}`), strict streamed body parsing, rate limits, deny-by-default `requireStaff`.
- Demo-mode signed sessions + Supabase SSR auth, `proxy.ts`, seed data, dashboard.
- Dictation intake → Claude structured extraction (`messages.parse` + Zod) with code-level sanitising, quota and keyless demo extractor.
- Safety modules: rules engine, emergency words, benefits lookup, WhatsApp HMAC, PHI-safe logs.
- Docs: PRD, briefs, QA checklist, threat model, decisions, Sarvam notes.

---

## Open items

| Item | Blocked on |
|---|---|
| Run migrations 0002, 0003 | A Supabase project |
| Kannada benefits text, kn/en TTS voices | Reviewed translation; Sarvam speaker IDs |
| QR code on the discharge card (A6) | Your OK to add a QR package |
| Playwright E2E (A7) | Your OK to add Playwright |
