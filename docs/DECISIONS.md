# Decisions

Short records of choices that shape the code. Newest first.

## D17. For every discharge, not one procedure
- The product covers any patient going home and their home caregiver: reading the summary aloud, medicine and doctor-visit reminders, voice check-ins, pregnancy care. C-section is one example, not the positioning; copy stays gender-neutral.
- Red/amber triage needs a clinician-signed rulebook per condition. The first one is post-surgery wound signs; dengue, fever and others are added the same way (content/rules/*.json), never by the AI.

## D16. WhatsApp messages are built by code, structured; SMS backs up emergencies
- Plan messages are a monospace medicine table (name, dose, 1-0-1 code, days), then warning signs, follow-up and 108. WhatsApp has no real tables, so monospace keeps columns aligned on every phone. Built only from approved fields, never written by the model.
- Voice notes read a `speakable()` copy with the formatting marks and emoji removed.
- If a red reply can't be delivered on WhatsApp, the same advice goes by SMS. Ward escalations go by SMS to the ward phone. Provider: Twilio (simple REST); India production needs a DLT-registered sender (MSG91 or Twilio with a registered entity).
- The QR on the card is a `wa.me` link with `START <code>` already typed, so the family scans and taps Send: no app, no website, no typing.

## D15. Ship as one Docker image; keys only at runtime
- `docker compose up` must work with zero keys (demo mode) for judges. Live mode reads keys from a local `.env` at runtime. `.dockerignore` and the pre-commit hook keep keys out of the image and the repo.
- `NEXT_PUBLIC_*` values are build arguments because Next compiles them into the browser bundle and CSP; they are public by design.

## D14. Voice first: one dictation box, details read from the words
- Wispr Flow types into the focused box, so intake has one autofocused box and **Ctrl+Enter**. Typed fields are optional corrections, never required.
- The patient's details come from the dictation: keyword parser live in the browser, then the same AI call as the plan, then validation in code. If something is missing, the app asks for it to be *said*, not typed.
- Speed matters for voice: extraction uses low reasoning effort (about 8 s for a full dictation).

## D13. Sign in before anything; deny by default at the front door
- `proxy.ts` + `routeAccess()`: a short public allow-list; everything else needs a staff session (real mode checks it with Supabase on every request). Pages and APIs still check again themselves, so a proxy mistake can't open data.
- New routes are protected automatically; making one public is a deliberate code change with a test.

## D12. Google sign-in for staff, allow-listed by the staff table
- Staff can use **Continue with Google** (Supabase OAuth, PKCE). Google only proves the email; access still needs a `staff` row made by an admin (`pnpm admin staff --google`). Anyone else is signed out at the callback.
- Email + password stays as a fallback. Families never log in.

## D11. Build for real use; demo mode stays only for demos and tests
- New features work against Supabase with real staff emails, real hospital records and real (consenting) phone numbers. `DEMO_MODE=true` remains for the judges' demo and CI, with made-up data only.
- Until legal review and consent are in place, real-mode testing uses consenting real numbers (the team) and made-up patient names.
- Staff accounts are created by `scripts/admin.mjs` (secret key, run locally). Passwords are shown once, in the operator's terminal only.

## D10. OpenAI is the default model provider; Claude stays optional
- **Decision:** extraction runs on OpenAI (`OPENAI_MODEL`, default `gpt-5.4-mini`; gpt-5-mini was retired Dec 2026) through Chat Completions with strict JSON-schema output (`lib/ai/openai.ts`, plain `fetch`, no SDK). `LLM_PROVIDER=auto` picks OpenAI when its key is set, else Claude, else the keyword reader.
- **Same safety either way:** schema-only output, refusal/length/invalid → empty draft + reason, Zod re-validation, `sanitizePlanFields`, nurse approval.
- **Privacy:** requests send `store: false`. Check OpenAI's API data-retention terms and the region before any real patient; demo data only until then.
- **AI in demo mode:** with a key set, AI runs on demo (made-up) data too. `DEMO_MODE` now controls only data and login.

## D9. Four languages; dictation fills the form
- **Languages:** Hindi, Tamil, Kannada and English. Kannada text falls back to English wherever a reviewed translation doesn't exist yet. We never ship machine-translated medical text unreviewed.
- **Wispr Flow** is used as a system-wide dictation app: it types into the focused box, so the app needs no SDK.
- **Patient details** are read from the dictation by a pure, keyless parser in the browser. It only suggests: every filled field is tagged, and hand edits always win. No AI call is needed, so it's free, instant and private.

## D8. Sarvam Vision as OCR pre-pass for photos and Indic scans
Sarvam Document AI (model `sarvam-vision`) parses PDF, JPG, PNG and TIFF in 23 languages, including Hindi and Tamil, for ₹0.50 a page. It is an async job API (upload, submit, poll, download). Documents stay on Sarvam's side for 8 days, and the processing region is not confirmed.
- **Decision:** photos and Hindi/Tamil or handwritten scans go through Sarvam Vision Parse first. Claude then structures the text into `PlanFields`. Typed English PDFs and DOCX go straight to Claude (D3).
- **Guards:**
  - Behind `OCR_PROVIDER=sarvam|claude`; the default is `claude` until tested on real samples.
  - A 60 s polling cap; fall back to Claude vision on failure.
  - Demo data only until Sarvam confirms region and retention in writing.
- **No new dependency:** REST with `fetch`. Ask before adding the `sarvamai` SDK.

## D7. TypeScript 6.0 and ESLint 9, not the newest majors
`eslint-config-next` 16.4 (typescript-eslint 8.74, eslint-plugin-react 7.37) supports only TypeScript below 6.1 and ESLint 9. We pinned `typescript ~6.0` and `eslint ^9`. Move up when `eslint-config-next` supports TypeScript 7 and ESLint 10.

## D6. WhatsApp audio needs a transcode step
Sarvam speech-to-text works best on 16 kHz mono WAV, and its text-to-speech outputs WAV or MP3, never Opus. WhatsApp voice notes are OGG/Opus.
- **Decision:** transcode inbound OGG to WAV before speech-to-text. Send replies as MP3 audio messages for the MVP.
- **Later:** a proper OGG/Opus voice note through a small ffmpeg worker.
- **In demo mode:** the web chat records WAV in the browser, so no transcode is needed.

## D5. Voice notes are capped at 30 seconds
Sarvam's REST speech-to-text rejects audio longer than 30 seconds. Check-in questions are short, so we ask families to keep replies short. A longer note gets the reply "please send it in two parts" instead of the batch API.

## D4. Speech-to-text routes Hindi to Wispr Flow when we have API access
`lib/speech/router.ts` sends Hindi to the Wispr Flow API when `WISPR_API_KEY` is set, and everything else to Sarvam. If Wispr fails, the same request falls back to Sarvam. Text-to-speech is always Sarvam, because Flow has none.

## D3. PDFs and images go straight to Claude
Claude reads PDFs and images natively, so we don't need PDF or OCR libraries. That removes dependencies, which shrinks the supply-chain risk. Word files go through `mammoth`, and Excel files through a small, maintained reader.

## D2. Triage rules are JSON validated by Zod, not YAML
JSON needs no extra parser and imports type-safely. `parseRulebook` rejects unknown fields and duplicate ids. A clinician signs each rulebook: the `signedBy` and `signedOn` fields are required.

## D1. The model never makes a safety decision
Claude fills strict schemas. Code decides red, amber or green, benefit answers come from a cited table, and the family hears only approved templates and the approved plan.
