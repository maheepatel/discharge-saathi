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

**Rules that bite:** never push to `main`; no AI co-author lines (the hook blocks them); ask before adding a package; no PHI in logs; `stripAadhaar` on free text.

---

## Log (newest first)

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
| Live Claude extraction test | `ANTHROPIC_API_KEY` in `.env.local` |
| Live Sarvam OCR test | `SARVAM_API_KEY` + `OCR_PROVIDER=sarvam` |
| Run migrations 0002, 0003 | A Supabase project |
| Kannada benefits text, kn/en TTS voices | Reviewed translation; Sarvam speaker IDs |
| QR code on the discharge card (A6) | Your OK to add a QR package |
| Playwright E2E (A7) | Your OK to add Playwright |
