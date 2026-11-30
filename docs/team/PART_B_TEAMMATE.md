# Part B brief: family side (teammate)

> Your branch: **`part-b`**. Common context for both of us: [PRD.md](../PRD.md). Every file in the repo, with its owner: [FILES.md](../FILES.md). Person A's brief: [PART_A_LEAD.md](PART_A_LEAD.md).

Hi! This is everything you need to build your half of Discharge-Saathi without asking for context. Read it top to bottom once, then work through the tasks in order.

**Your part:** everything the family touches. That means approving the plan, turning it into a Hindi or Tamil voice note, the teach-back question, the web chat, voice check-ins, the benefits answers, WhatsApp, and **who is who on WhatsApp** (contacts, join codes, the `/start` page).

**Person A's part:** intake (upload, OCR, Excel), the nurse dashboard, flags, escalation, demo mode, the eval and E2E tests. See [PRD.md §13](../PRD.md#13-work-split-two-people-two-parts).

---

## 0. Read first (30 minutes)

1. [PRD.md](../PRD.md): what we're building and why, with every diagram and the tech stack. Read §8.4 (staff vs family) and §8.5 (website and entry) closely: they are yours to build.
2. [BUILD_MAP.md](../BUILD_MAP.md): files and build order.
3. [ENGINEERING.md](../ENGINEERING.md): the rules we follow (short; every rule is checked).
4. [THREAT_MODEL.md](../THREAT_MODEL.md): T1, T2, T3, T5, T10 and T11 are yours.
5. [vendor-notes/SARVAM.md](../vendor-notes/SARVAM.md): the speech API details you'll need.
6. [QA_CHECKLIST.md](../QA_CHECKLIST.md): run it on every file before you push.

## 1. Setup (20 minutes)

```bash
git clone <repo-url> discharge-saathi && cd discharge-saathi
git config user.name "Your Name"            # your own GitHub identity
git config user.email "your-github-email"
git config core.hooksPath .githooks         # blocks AI co-author lines
git checkout part-b                         # your branch, never main
pnpm install
cp .env.example .env.local                  # works with no keys (DEMO_MODE=true)
pnpm dev                                    # http://localhost:3000
pnpm verify                                 # lint + typecheck + 111 tests: must be green
```

Sign in with **Continue as demo nurse**. Try **Intake → Use sample text → Create draft**. You land on `/confirm/<id>`, the read-only review screen. Making it editable and approvable is your first task.

Keys: you get your own Sarvam key (dashboard.sarvam.ai, ₹100 free credit). The lead shares the Anthropic key in person or through a password manager, **never in chat**. Keys go only in `.env.local`. Set `DEMO_MODE=false` only when you have the keys and Supabase.

## 2. Rules you must not break

1. **The model never makes a safety decision.** Red/amber/green comes from `triage()` in `lib/triage/rules-engine.ts`. Benefit answers come from `lookupBenefit()`. Family replies come from approved templates in `content/templates/`, plus the approved home plan.
2. **Nothing reaches a family before a nurse approves.** `sendToFamily()` must refuse unless the latest plan has `approved_at` and `approved_by`. Write the test for this first.
3. **Validate every outside input with a `.strict()` Zod schema:** request bodies, Meta payloads, model output, transcripts.
4. **No PHI in logs.** Use `log` from `lib/log.ts` only. Never log a transcript, phone number, name or plan text. Log ids, counts and reasons.
5. **No Aadhaar, ever.** Run `stripAadhaar()` on any free text before storing it.
6. **Secrets stay on the server.** Any module that reads `env` starts with `import "server-only"`. No `NEXT_PUBLIC_` secrets.
7. **Fail safe, never silent.** If an AI, STT, TTS or WhatsApp call fails, send the holding message template and raise an **amber** flag.
8. **Ask before adding a package.** Tell the lead the name, its weekly downloads and why. Never install from the outside skill repos (see `docs/SECURITY_REVIEW.md`).
9. **Commits:** Conventional Commits, your own identity, **no `Co-Authored-By` or "generated with" lines.** The hook blocks them.
10. **Claude code:** use `client.messages.parse` + `zodOutputFormat`, the model from `MODEL.extraction` in `lib/config/constants.ts`, `max_tokens: MODEL.maxTokens`, and effort `MODEL.effort`. Handle `stop_reason === "refusal"` and `"max_tokens"`, and re-validate `parsed_output` with Zod. Copy the pattern in `lib/ai/extract-plan.ts`.

## 3. Building blocks you can use today

| Need | Use | File |
|---|---|---|
| Route wrapper with requestId + safe errors | `withRoute(async (req, ctx, { requestId }) => …)` | `lib/http/errors.ts` |
| A safe error to return | `throw new HttpError(403, "Message for the user")` | `lib/http/errors.ts` |
| Staff check in a route | `const staff = await requireStaff({ roles: ["nurse", "doctor"] })` | `lib/http/require-staff.ts` |
| Staff check in a page | `const staff = await requireStaffPage()` | `lib/auth/guard.ts` |
| JSON body | `await parseJsonBody(req, StrictSchema, { maxBytes })` | `lib/http/parse-body.ts` |
| Rate limit | `rateLimit("ai", staff.userId)` / `rateLimit("webhook", ip)` | `lib/http/rate-limit.ts` |
| Logging | `log.info("event_name", { requestId, patientId })` | `lib/log.ts` |
| Plan schema | `PlanFieldsSchema`, `sanitizePlanFields()` | `lib/ai/schemas.ts` |
| Latest plan for a patient | `getLatestPlan(staff, patientId)` | `lib/db/plans.ts` |
| Triage | `triage(rulebook, answers, { emergency, finalAttempt })` | `lib/triage/rules-engine.ts` |
| Emergency words | `detectEmergency(transcript)` | `lib/triage/emergency.ts` |
| Rulebook | `parseRulebook(rulebookJson)` with `content/rules/c-section.json` | `lib/triage/rules-engine.ts` |
| Benefits | `lookupBenefit(parseBenefitsTable(json), intent, lang)` | `lib/benefits/lookup.ts` |
| STT provider choice | `chooseSttProvider(lang, { wisprAvailable })` | `lib/speech/router.ts` |
| Webhook HMAC | `verifyWhatsAppSignature(rawBody, header, secret)` | `lib/channels/whatsapp-signature.ts` |
| Demo data | `demoStore()` (patients, plans, flags) | `lib/demo/store.ts` |
| Constants | `MODEL`, `LIMITS`, `TIMING`, `SARVAM`, `LANGUAGES` | `lib/config/constants.ts` |

**Demo vs real data:** every data function takes the `StaffContext`. If `staff.mode === "demo"`, read and write `demoStore()`. Otherwise use `createSupabaseServerClient()` (RLS applies). Family endpoints have no staff session: use `createSupabaseAdminClient()` **only after** you've checked the family link token. Copy the pattern in `lib/db/plans.ts`.

## 4. Contracts with Part A (don't change without telling the lead)

```ts
// lib/channels/types.ts (you create this)
export type SendContext = { requestId: string; hospitalId: string; mode: "demo" | "supabase" };
export type OutboundMessage = { text: string; audioPath?: string };
export interface Channel {
  send(ctx: SendContext, patientId: string, msg: OutboundMessage): Promise<{ externalId: string | null }>;
}

// lib/channels/send.ts (you): the ONLY way to message a family
export async function sendToFamily(ctx: SendContext, patientId: string, msg: OutboundMessage): Promise<void>;
// Throws HttpError(409, "Plan not approved") unless the latest plan is approved.

// lib/checkins/conversation.ts (you); A's /api/checkins/[patientId]/trigger calls it
export async function startCheckin(ctx: SendContext, patientId: string, day: 1 | 3 | 7 | 14): Promise<{ checkinId: string }>;

// Flags you write (A's dashboard reads them): table `flags` in 0001_init.sql
// level: "amber" | "red"; rule_ids: string[] (from triage().firedRules, or ["EMERGENCY"], ["STT_FAILED"], …)
// evidence: { transcriptExcerpt: string (≤ 200 chars, Aadhaar stripped), photoPath?: string, reasons: string[] }
```

Also yours, called by Person A:

```ts
// lib/identity/join-code.ts: A's printable discharge card calls it
export async function issueJoinCode(staff: StaffContext, patientId: string): Promise<{ code: string; expiresAt: string; startUrl: string }>;

// lib/channels/send.ts: A's escalation calls it. No patient name in the text.
export async function sendStaffAlert(ctx: SendContext, staffUserId: string, text: string): Promise<void>;
```

In demo mode, add `checkins` and `messages` arrays to `demoStore()` in `lib/demo/store.ts`. That file is shared, so tell the lead before you push it.

---

## 5. Your tasks, in order

All tasks happen on your `part-b` branch, one task at a time and in order. For each one: tests first for safety logic, then code, then `pnpm verify` and `pnpm build`, then a manual browser check, then the QA checklist, then commit and push to `part-b`.

### B1. Editable confirm screen + Approve (≈ 1.5 h)

**Goal:** the nurse corrects the extracted fields and approves. Approval locks the plan.

**Files**
- `app/(staff)/confirm/[patientId]/page.tsx`: make it editable. Keep the original text on the right.
- `app/(staff)/confirm/[patientId]/plan-editor.tsx` (client): inputs for each field; add and remove medicine rows; "check" badges on uncertain fields.
- `app/api/plans/[id]/approve/route.ts`: POST.
- `lib/db/approve.ts`: `approvePlan(staff, patientId, fields)`.

**Behaviour**
1. `requireStaff({ roles: ["nurse", "doctor"] })`, then `rateLimit("ai", staff.userId)`.
2. Body `{ fields: PlanFieldsSchema }` as a strict object, then run `sanitizePlanFields`.
3. Approval needs at least one medicine **or** an explicit `notes` saying there are none. Otherwise 422.
4. If the plan is already approved, return 200 and change nothing (idempotent).
5. Update `plans`: `fields`, `approved_by = staff.userId`, `approved_at = now()`. Set the patient's `status` to `approved`.
6. Write `audit_log` `{ action: "plan_approved", entity: "plan", entity_id }`. The migration has no insert policy for staff, so do this with the admin client **after** the staff check, or add a migration `0002_audit_insert.sql` with an insert policy scoped to `current_hospital_id()`. Agree this with the lead.
7. Kick off B2 (home plan). Don't block the response on TTS: return `{ homePlanReady: false }` and let the page poll or refresh.

**Tests first** (`tests/unit/approve.test.ts`)
- An unapproved plan can be approved; `approved_by` and `approved_at` are both set.
- Approving twice is a no-op.
- Another hospital's patient → 404.
- No medicines and no notes → 422.
- Unknown keys in the body → 400.

**Manual check:** Intake → sample → edit a dose → Approve → the dashboard shows "Approved".

### B2. Home plan in Hindi/Tamil + voice note (≈ 2 h)

**Goal:** the approved fields become at most 8 simple sentences in the family's language and script, then audio.

**Files**
- `content/templates/c-section.json`: the surgeon-signed template. It holds fixed sentences per language with slots, the holding message, the teach-back questions and the check-in questions. Mark it `"signedBy": "DEMO"` like the rulebook.
- `lib/ai/simplify-plan.ts`: Claude with a schema `{ sentences: string[] }`. The system prompt says: use only the given fields, native script, short sentences, no new medicines or advice, and never ask for OTP, money or Aadhaar (T10).
- `lib/ai/check-home-plan.ts` (pure): every medicine name in the output must be in the approved fields (compare transliterations with care, so keep a small alias map in `content/synonyms/medicines.json`). If not, reject and use the template-only version.
- `lib/speech/tts.ts`: Sarvam Bulbul REST.
  - `POST {SARVAM.baseUrl}/text-to-speech`, header `api-subscription-key`, body `{ model: SARVAM.ttsModel, text, language_code, speaker: SARVAM.speakers[lang], speech_sample_rate: SARVAM.ttsSampleRate }`. Read the response from `audios[0]` (base64 WAV).
  - Check the exact field names against docs.sarvam.ai before you code; `speech_sample_rate` in particular is not confirmed in our notes.
  - Cache per sentence: key `sha256(lang + speaker + text)`, stored in Supabase Storage (or a Map in demo mode).
  - Each request must stay ≤ `LIMITS.ttsMaxChars`, so split on sentences.
  - **Always send `model`**: without it Sarvam falls back to v3 and the v4 speakers return 400.
- In DEMO_MODE or with no Sarvam key: return no audio and show the text with a "voice off in demo" badge.

**Tests first**
- `check-home-plan`: an extra medicine → rejected; a missing medicine → allowed; a Hindi transliteration matches through the alias map.
- `tts` text splitting: no chunk over the limit, and sentence order is kept.
- `simplify-plan` output parsing: refusal → template fallback; `max_tokens` → template fallback.

**Manual check:** approve a Hindi patient → the audio player plays about 60 s. Approve a Tamil patient → Tamil audio.

### B3. Teach-back (≈ 45 min)
- After the welcome note, ask one question from the template (for example "Bukhaar aaye to aap kya karenge?").
- Classify the reply with Claude into `{ understood: boolean }` against the expected answer from the template. A strict schema; no free text goes back to the family.
- Pass → patient `onboarded`. Two fails → `needs_explaining` + an amber flag `rule_ids: ["TEACHBACK_FAILED"]`.
- **Tests:** the state transitions, written as a pure function `nextTeachbackState(state, understood)`.

### B4. Family web chat + STT (≈ 1.5 h)

**Files**
- `app/family/[patientId]/page.tsx` + `chat.tsx` (client): WhatsApp-like bubbles, a hold-to-record mic (MediaRecorder → WAV), a photo button and a text box. It must work at **360 px** width.
- `lib/family/link-token.ts`: an HMAC-signed `{ patientId, exp }` token, the same pattern as `lib/auth/demo-session.ts`. The staff confirm page shows the family link. **Tests first:** tampered token, expired token, wrong patient.
- `app/api/family/[patientId]/message/route.ts`: multipart; checks the token first, then `rateLimit("ai", patientId)`.
  - Audio: ≤ 30 s, ≤ 2 MB, WAV only (check the magic bytes `RIFF....WAVE`).
  - Photo: JPEG/PNG/WEBP by magic bytes, ≤ 5 MB.
  - Store media in `patient-media` under a random path.
- `lib/speech/stt.ts`: Sarvam Saaras REST.
  - `POST {SARVAM.baseUrl}/speech-to-text`, multipart `file`, `model: SARVAM.sttModel`, `mode: SARVAM.sttMode`, `language_code`. Read `transcript`.
  - Use `chooseSttProvider()`. If Wispr fails, retry on Sarvam.
  - Below `LIMITS.sttMinConfidence`, or on an empty transcript, ask again, at most `LIMITS.sttMaxRetries` times, then amber.

**Manual check:** record "mujhe thoda bukhaar hai" and see the transcript and a reply.

### B5. Check-in conversation + triage wiring (≈ 2 h)

**Files**
- `lib/ai/extract-answer.ts`: transcript → `CheckinAnswersSchema` (from `lib/triage/types.ts`) **or** `{ question: true, intent }`. Strict schema, effort `low` is fine.
- `lib/checkins/conversation.ts`: `startCheckin()` and `handleReply()`.
  1. `stripAadhaar(transcript)`
  2. `detectEmergency(transcript)` → if true: red **now**, with the 108 template.
  3. Extract answers and merge them with the earlier answers for this check-in.
  4. Read back numbers ("Aapne dard 7 bataya, sahi?"). A "no" clears that field.
  5. `triage(rulebook, answers, { finalAttempt: attempts >= 1 })`.
  6. `needs_more` → ask for the missing field from the template. `complete` → save the level; red/amber → insert a flag.
  7. Reply from templates only: red = "Nurse aapko 2 ghante mein phone karegi. Emergency ho to 108." etc.
- `content/synonyms/symptoms.json`: bukhaar / taap / kaichal = fever, and so on, as hints for the extraction prompt.

**Tests first** (`tests/unit/conversation.test.ts`, with Claude and STT mocked)
- An emergency word → red without calling Claude.
- Fever + wound discharge → red, rule R1.
- Pain missing → asks once; still missing → amber.
- A read-back "no" clears pain and asks again.
- A Claude failure → holding message + amber `["AI_FAILED"]`.

### B6. Benefits Q&A wiring (≈ 45 min)
- `lib/ai/classify-question.ts`: the question → one of `BENEFIT_INTENTS` or `"care"` or `"other"` (strict enum).
- Benefit intent → `lookupBenefit()` → reply with the answer text plus the helpline number. The source URL is stored in `messages` for audit.
- `"care"` → answer **only** from the approved home plan sentences (pick the matching sentence; no free generation). `"other"` → "Main yeh nurse ko bata deti hoon" + an amber flag.
- **Test:** "hospital paise maang raha hai" → `pmjay_extra_charge`, the Hindi answer, and 14555.

### B7. WhatsApp channel (2-hour timebox, ≈ 2 h)
- `app/api/whatsapp/webhook/route.ts`:
  - **GET:** compare `hub.verify_token` with `env.WHATSAPP_VERIFY_TOKEN` in constant time, then return `hub.challenge`.
  - **POST:** read the **raw** body (`await req.text()` with a cap), run `verifyWhatsAppSignature` first, else 401. Parse with a strict-enough Zod schema; Meta adds fields, so only pick what you need. Return 200 within 1 s and process after (`after()` from `next/server`).
  - Dedupe on `message.id` through the unique `messages.external_id`; an insert conflict means skip.
- `lib/channels/whatsapp.ts`: send text and audio (upload media → media id → send). Download inbound audio with the server token.
- OGG/Opus → WAV needs ffmpeg. If there's no worker in time, send text-only replies on WhatsApp and keep voice on web chat. Say so in the demo.
- Use Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:3000`) for the webhook URL while developing.
- **Tests:** GET verify (good and bad token); POST with a bad signature → 401; a duplicate message id processed once.
- **Sender routing** (`lib/identity/resolve-sender.ts`, pure and fully unit-tested): follow the flowchart in PRD §8.4 exactly.
  - `metadata.phone_number_id` → hospital; unknown → ignore.
  - The sender is in `patient_contacts` → the family agent (several patients → ask which).
  - The sender is a staff phone → "please use the dashboard".
  - Otherwise → the generic reply + an `unmatched_senders` upsert. **Never store a stranger's message content.**
- If it doesn't work by the end of the timebox, stop and polish B4 instead. Routing and join codes still get built and tested, because the web chat and start page use them.

### B8. Join codes, `/start` page and contacts (≈ 1.5 h)

**Goal:** a family can link their WhatsApp number to the patient safely, and opt in, using the card the nurse hands them.

**Files**
- Migration: [`supabase/migrations/0002_identity_and_whatsapp.sql`](../../supabase/migrations/0002_identity_and_whatsapp.sql) (already written, **not yet run**). Run `supabase db reset` (or apply it in the Supabase SQL editor on a scratch project) and fix anything that fails **before** writing code on top of it.
- `lib/identity/join-code.ts`:
  - `issueJoinCode()`: 8 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O/1/I/L), using `crypto.randomInt`. Store `sha256(code + server pepper)` only. Expires in 14 days. The plan must be approved, otherwise 409.
  - `redeemJoinCode(hospitalId, code, senderPhone)`: looked up by hash. It refuses if the code is used, expired or `attempts >= 5`. On success: `used_at`, `used_by_phone_e164`, a `patient_contacts` row (`verified_by: "join_code"`, `whatsapp_opt_in_at: now()`).
- `app/api/patients/[id]/join-code/route.ts`: POST, nurse or doctor, `rateLimit("ai", userId)`.
- `app/start/[code]/page.tsx`: public and server-rendered.
  - It checks the code's **format only** (no database hit, so it can't be used to test codes) and shows the hospital name plus the Hindi/Tamil "how it works" text from `content/templates/`.
  - The "Open WhatsApp" button links to `https://wa.me/<number>?text=START%20<code>`.
  - It also links to the web chat as a backup.
  - **No patient name or data on this page.** `robots: noindex`.
- The primary contact: when a plan is approved (B1), insert the intake phone as a `patient_contacts` row with `verified_by: "nurse"`, `is_primary: true`.
- In demo mode, keep `contacts` and `joinCodes` arrays in `demoStore()`.

**Tests first** (`tests/unit/identity.test.ts`)
- Codes use only the allowed alphabet, are 8 long, and differ across 1,000 draws.
- Redeem works once; a second redeem fails; an expired code fails; after 5 failed tries for a code it is locked.
- `resolveSender`: contact → family; two patients → "ask which"; staff number → dashboard reply; stranger → generic reply; unknown hospital number → ignore.
- The start page with a malformed code shows "ask for a new card" and makes no database call.

**Manual check:**
1. Approve a plan, then `POST /api/patients/<id>/join-code` → open `/start/<code>` at 360 px width.
2. Simulate an inbound `START <code>` in the web chat or webhook test → a contact row appears and the welcome message is sent.

---

## 6. How to test every change

1. **Unit:** `pnpm test`. Safety logic gets tests **before** code: approval gate, link token, triage wiring, read-back, emergency path.
2. **Types and lint:** `pnpm verify` must be green. No `any`, no `eslint-disable` without a comment saying why.
3. **Browser:** run `pnpm dev`, click through the exact flow, and keep DevTools open. No console errors, and failed network calls show `{error, requestId}`.
4. **Mobile:** DevTools device toolbar at 360 × 740 for `/family/*`.
5. **Security spot checks** for every new route:
   - No session → 401.
   - Another hospital's id → 404.
   - Extra JSON key → 400.
   - Oversized body → 413.
   - 30 fast requests → 429.
6. **Logs:** watch the `pnpm dev` terminal. No names, phones, transcripts or plan text may appear.
7. **Production build:** run `pnpm build` before every push. Next catches things `dev` doesn't.
8. Run [QA_CHECKLIST.md](../QA_CHECKLIST.md) on every file you changed.

## 7. Git workflow

You work on **`part-b`** the whole time. Person A works on `part-a`. We merge both into `main` together at the end, once everything works (PRD §13.3).

```bash
git checkout part-b
git pull origin part-b             # start of every session
# … work on one task (B1, B2 …), with small commits …
pnpm verify && pnpm build          # before every push
git add <files>                    # never `git add .env*` or `git add .`
git commit -m "feat(b1): approve route with idempotent lock"
git push origin part-b             # push at least every couple of hours
```

- **Never push to `main`.** Never force-push `part-b` after Person A has pulled it.
- One task = a few commits starting with `feat(bN):`, `fix(bN):` or `test(bN):`, so the history reads task by task.
- Need something from `part-a` (a shared file A changed)? Run `git pull origin part-a` into `part-b` and fix any conflicts there. Then `pnpm verify`.
- Changing a **shared file** (PRD §13.1)? Tell A first, change it in one small commit, and push straight away.
- **Merge day:** open the PR `part-b → main` with what's done, how you tested it, and screenshots. A reviews it; you review A's `part-a → main`.
- Never commit `.env.local`, real patient data, audio of real people, or keys. CI runs gitleaks.

## 8. Definition of done (every task)

- [ ] Tests for the safety logic were written first and pass
- [ ] `pnpm verify` and `pnpm build` are green
- [ ] Clicked through in the browser; no console errors
- [ ] The security spot checks pass for new routes
- [ ] No PHI in logs; Aadhaar stripped; `server-only` on modules that read secrets
- [ ] Failure paths send the holding message and raise an amber flag
- [ ] QA checklist done for each changed file
- [ ] Pushed to `part-b`, and the task is ticked in the progress table below

## 9. When you're stuck

- Re-read the relevant section of the PRD and this brief.
- Check `docs/DECISIONS.md`: the answer may already be recorded.
- A bug that took more than 30 minutes goes into `docs/LEARNINGS.md`: the symptom, the cause and the fix.
- Message the lead with the requestId, the exact steps and what you expected. Never paste keys or patient data.

## 10. Progress table (update as you push)

| Task | Status | Commit | Notes |
|---|---|---|---|
| B1 Approve | ⬜ | | |
| B2 Home plan + TTS | ⬜ | | |
| B3 Teach-back | ⬜ | | |
| B4 Web chat + STT | ⬜ | | |
| B5 Check-in conversation | ⬜ | | |
| B6 Benefits wiring | ⬜ | | |
| B7 WhatsApp + sender routing | ⬜ | | |
| B8 Join codes + /start + contacts | ⬜ | | |
