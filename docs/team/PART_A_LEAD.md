# Part A brief: staff side (lead)

> Your branch: **`part-a`**. Common context for both of us: [PRD.md](../PRD.md). Every file in the repo, with its owner: [FILES.md](../FILES.md). Person B's brief: [PART_B_TEAMMATE.md](PART_B_TEAMMATE.md).

**Your part:** everything the hospital staff touch, plus the parts that tie the demo together:
- Intake: upload, Sarvam Vision OCR, Excel import.
- The check-in trigger, dashboard flags with the Called button, and escalation with staff alerts.
- The public website and the printable discharge card.
- Demo mode, the triage eval, Playwright, and the deploy.

**Already done (on `main`):**
- The app shell, staff login (demo and Supabase) and the dashboard list.
- The HTTP helpers, the dictation intake, Claude extraction and the review page.
- The PRD and both briefs.

---

## 0. Read first
1. [PRD.md](../PRD.md), in full. You own §6 F2, F3, F8, F11, F12 and the A half of F13.
2. [ENGINEERING.md](../ENGINEERING.md), [THREAT_MODEL.md](../THREAT_MODEL.md) (T4, T6, T8, T9, T11, T12, T14 are yours), [DECISIONS.md](../DECISIONS.md) (D3, D8).
3. [vendor-notes/SARVAM.md](../vendor-notes/SARVAM.md), the Document AI section.
4. [QA_CHECKLIST.md](../QA_CHECKLIST.md): on every file, before every push.

## 1. Setup

```bash
git checkout part-a
git pull origin part-a
git config core.hooksPath .githooks
pnpm install
pnpm verify        # must be green before you start
pnpm dev
```

Preview in the Claude app: launch config `discharge-saathi`, port 5340.

## 2. Rules (same as Part B; the important ones again)
1. Code decides triage; the AI only fills schemas. A failed AI or OCR call → empty draft + reason, never a guess.
2. `withRoute` → `requireStaff` → `rateLimit` → strict Zod or file checks, in that order, on every route.
3. No PHI in logs; `stripAadhaar` on all free text; `server-only` on modules that read secrets.
4. Ask before adding any package (QR code, Playwright, xlsx helpers).
5. No AI co-author lines in commits.

## 3. Contracts you rely on from Part B (PRD §13.2)
- `startCheckin(ctx, patientId, day)`: your trigger route calls it.
- `sendStaffAlert(ctx, staffUserId, text)`: your escalation calls it.
- `issueJoinCode(staff, patientId)`: your discharge card calls it.
- Flags rows written by B: `level`, `rule_ids`, `evidence { transcriptExcerpt, photoPath?, reasons }`.

Until B pushes them, write a **local stub** with the same signature in your own file (for example `lib/stubs/part-b.ts`) and swap the import when `part-b` lands. Never edit B's files.

---

## 4. Your tasks, in order

### A1. Upload intake + Sarvam Vision OCR (≈ 2 h)

**Goal:** a PDF, DOCX or phone photo of a discharge summary becomes a draft plan.

**Files**
- `lib/intake/validate-upload.ts` (pure): checks magic bytes, not the extension. PDF is `%PDF-`; PNG is `89 50 4E 47`; JPEG is `FF D8 FF`; WEBP is `RIFF....WEBP`; DOCX is `PK 03 04` plus `[Content_Types].xml` inside. Max `LIMITS.uploadMaxBytes` (10 MB). Anything else → 415.
- `lib/intake/parse-docx.ts`: `mammoth.extractRawText`. Cap the output at 30,000 characters (zip-bomb guard: refuse if the text is over 2 MB).
- `lib/ocr/sarvam-vision.ts`: REST with `fetch`, no SDK.
  - Upload → `POST /doc-ai/v1/job/parse` (language hint `hi-IN`, `ta-IN` or `en-IN`, output Markdown) → poll status every 2 s, with a **60 s total cap** → fetch the results.
  - Header `api-subscription-key`. The exact status and download paths are not in our notes: read docs.sarvam.ai first and record them in `vendor-notes/SARVAM.md`.
  - Return `{ ok: true, text } | { ok: false, reason: "timeout" | "api_error" | "empty" }`.
- `lib/config/env.ts`: add `OCR_PROVIDER: z.enum(["claude", "sarvam"]).default("claude")`. This is a shared file: tell B.
- `app/api/intake/upload/route.ts`: multipart (`await req.formData()`), with a declared size check **before** reading.
  - Fields: the same patient fields as dictation, plus `file`.
  - Flow: validate → (DOCX → text) / (image or Indic scan with `OCR_PROVIDER=sarvam` → Sarvam text, falling back to Claude vision) / (PDF → Claude document) → `extractPlan` → `createDraft` with `source: "upload"`.
  - Store the original in the `patient-media` bucket under a random path (Supabase mode only).
- `app/(staff)/intake/upload-form.tsx`: a file picker with a camera option on phones (`accept="image/*,.pdf,.docx" capture="environment"`).

**Tests first** (`tests/unit/upload.test.ts`)
- Each magic-byte type is accepted; a `.pdf` that is really a PNG → treated as PNG; an `.exe` renamed to `.pdf` → 415; 10 MB + 1 byte → 413.
- Sarvam client with `fetch` mocked: success, a timeout after 60 s (fake timers), a 5xx → `api_error`, and empty text.
- The route falls back to Claude when Sarvam fails, and the draft notes say `ocr_fallback`.

**Manual check:** upload a PDF made from the sample text, and a phone photo of it → both give correct medicines. Try Hindi text in a photo with `OCR_PROVIDER=sarvam`.

**Bottlenecks to watch:**
- Never hold the whole file twice in memory.
- The OCR polling must stop at 60 s.
- Large PDFs: Claude allows 32 MB/600 pages, but we cap at 10 MB.

### A2. Excel / CSV import (≈ 1 h)
- `lib/intake/parse-excel.ts`: `read-excel-file` for XLSX; CSV by hand (split on lines, handle quoted commas).
  - Columns: `name, phone, language, discharge_date, procedure, notes`.
  - Each row goes through a strict Zod schema (reuse `normalizeIndianPhone`, `withinDischargeWindow`).
  - Max 200 rows.
- `app/api/intake/excel/route.ts` → `{ created, rejected: [{ row, reason }] }`. The reason names the column, never the value.
- Rows only create draft patients with empty plans (`uncertain: ["all"]`): no AI call per row (cost bottleneck).
- **Tests:** a good file; a bad phone in row 3 (rows 1, 2, 4 still created); 201 rows → 413; formula cells are read as values, not executed; a CSV with BOM and quoted commas.

### A3. Check-in trigger (≈ 30 min)
- `app/api/checkins/[patientId]/trigger/route.ts`: staff only, body `{ day: 1 | 3 | 7 | 14 }` strict.
  - The patient must be `onboarded` or `approved`, otherwise 409. Calls B's `startCheckin`.
  - The same day twice → 409 (the `checkins` unique key on `patient_id, day`).
- Dashboard buttons "Send day 1 / 3 / 7 / 14 check-in" per patient (demo only label: "demo button").
- **Tests:** a wrong day → 400; an unapproved patient → 409; a duplicate → 409.

### A4. Dashboard flags + Called (≈ 1.5 h)
- `lib/db/queries.ts`: `listOpenFlags` returns flags joined with the patient's display name, **red first, then oldest first**, `.limit(200)`.
- Flag card: level, patient, minutes since raised, rule ids with their reasons (from the rulebook), the transcript excerpt as plain text, and the photo through a **short-lived signed URL** (60 s), never a public URL.
- `app/api/flags/[id]/called/route.ts`: nurse only. Sets `called_at` and `called_by`, idempotently, and writes `audit_log`.
- Live updates: poll `router.refresh()` every 5 s while the tab is visible (stop when hidden). Supabase Realtime is later.
- **Tests:** ordering (red before amber, then by time); Called twice is a no-op; a nurse from another hospital → 404.

### A5. Escalation + staff alerts (≈ 1 h)
- `lib/escalation.ts` (pure core + a thin runner): find red flags with `called_at is null`, `escalated_at is null` and `created_at < now - TIMING.escalateAfterMs` (`escalateAfterMsDemo` in demo).
  - Set `escalated_at`, then call `sendStaffAlert` for each staff member with `receives_escalations` (or the hospital's ward phone).
  - The alert text has **no patient name**: "Red flag, Ward 4, patient ****0001, rule R1. Open the dashboard."
- Runner: Vercel Cron hitting `POST /api/cron/escalate`, protected with a `CRON_SECRET` header (constant-time compare), plus a "Run escalation now" demo button.
- **Tests:** the 2-hour boundary (1:59 no, 2:00 yes); an already escalated flag is not repeated; a Called flag is never escalated.

### A6. Public website + discharge card (≈ 1.5 h)
- `app/page.tsx`: the public site. It covers:
  - The problem, then how it works (5 steps).
  - The safety model (the AI never decides; nurse approval; data in India).
  - A demo video slot, buttons for "Staff sign in" and "Contact", and the footer.
  - Mobile first; LCP under 2.5 s (no heavy images, system fonts).
- `app/(staff)/card/[patientId]/page.tsx`: the printable discharge card (A6 size, `@media print`).
  - Shows the hospital name, its WhatsApp number, the QR for `startUrl` from `issueJoinCode`, and the code in large type.
  - Lists "Warning signs: fever, wound discharge, heavy bleeding, pain 7+", with "Emergency: 108" and "PM-JAY help: 14555".
  - **Never the plan details** (the card can get lost).
- **QR code:** needs a package (for example `qrcode`). **Ask before installing.** Never use an online QR service, because the code would leak to a third party.
- **Tests:** the card page is staff-only; it is refused before approval (409 from `issueJoinCode`).

### A7. Demo mode, triage eval, Playwright (≈ 2 h)
- `lib/demo/canned.ts`: recorded family replies (text + WAV fixtures) per scenario: fine, fever + discharge (red), pain 8 (red), unclear (amber), emergency word (red).
- `tests/eval/triage-eval.ts`: 40 labelled replies → run through B's answer extraction + `triage()` → % correct. The target is **≥ 90%**. In CI, run it with recorded model outputs so it needs no key.
- Playwright (**ask before installing**): `tests/e2e/demo-flow.spec.ts` covers login → intake sample → approve → trigger day 3 → canned red reply → red row within 5 s → Called.
- **Tests:** the eval script itself prints a confusion table, red/amber/green × expected.

### A8. Deploy + submission (both, ≈ 2 h)
- Vercel project in region `bom1`. Env vars from `.env.example`; set `DEMO_SESSION_SECRET` (32+ chars) and `CRON_SECRET`.
- Supabase: run migrations 0001 + 0002 and the seed; create staff users; turn on backups.
- Run `launch-gate` over `LAUNCH.md`, record a backup demo video, and write the submission.

---

## 5. How to test every change
1. `pnpm verify` and `pnpm build`, both green.
2. Click through in the preview: no console errors; failures show `{ error, requestId }`.
3. Security spot checks on new routes:
   - No session → 401; another hospital → 404.
   - Extra key → 400; a big body or file → 413; the wrong file type → 415; a flood → 429.
4. Watch the server log: no names, phones, transcripts or plan text.
5. Run the [QA checklist](../QA_CHECKLIST.md) on every changed file. Fix what you find **before** moving to the next task.

## 6. Git workflow
```bash
git checkout part-a && git pull origin part-a
# work on one task (A1, A2 …)
pnpm verify && pnpm build
git add <files>
git commit -m "feat(a1): upload intake with magic-byte checks"
git push origin part-a
```
- Never push to `main`. Pull `part-b` into `part-a` when you need B's contracts: `git pull origin part-b`.
- Merge day (PRD §13.3): PR `part-a → main` first, then `part-b → main`, then the full demo on `main`.

## 7. Definition of done (every task)
- [ ] Safety tests written first, passing
- [ ] `pnpm verify` + `pnpm build` green
- [ ] Clicked through; no console errors; spot checks pass
- [ ] No PHI in logs; QA checklist done
- [ ] Pushed to `part-a`; progress table updated

## 8. Progress table

| Task | Status | Commit | Notes |
|---|---|---|---|
| Steps 0–1 shell, auth, dashboard list | ✅ | 9d85e75 | on main |
| Dictation intake + Claude extraction | ✅ | 9d85e75 | live key path untested |
| UI foundation (ui.tsx, icons, dashboard, intake, review) | ✅ | (this push) | shared with part-b |
| A1 Upload + Sarvam OCR | ✅ | 5127c4e + this push | Live-tested: OpenAI on text, Sarvam OCR → OpenAI on a photo |
| A2 Excel import | ✅ | this push | CSV + XLSX live-tested; batch insert (2 DB calls) |
| A3 Check-in trigger | ✅ | this push | Uses `lib/stubs/part-b.ts` until B's `startCheckin` lands (records, doesn't send) |
| A4 Dashboard flags + Called | ✅ | this push | Red-first cards, Mark called, live refresh 5 s |
| A5 Escalation + staff alerts | ✅ | this push | Sweep every 30 s from the dashboard; alert is a stub until B |
| A6 Public site + discharge card | ✅ | this push | Card + QR (`qrcode`, drawn server-side); uses the `issueJoinCode` stub; QR opens B's `/start/<code>` |
| A7 Demo, eval, Playwright | 🟡 | this push | Demo replies + scenario eval done; Playwright needs OK |
| A8 Deploy + submission | ⬜ | | both |
