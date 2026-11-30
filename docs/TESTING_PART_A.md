# Test Part A yourself

About 15 minutes. Everything runs on made-up demo patients.

## 0. Start

```powershell
git checkout part-a
git pull origin part-a
pnpm install
pnpm verify          # expect: lint OK, typecheck OK, all tests pass
pnpm dev             # open http://localhost:3000
```

`.env.local` needs `OPENAI_API_KEY` and `SARVAM_API_KEY` for the live AI steps. Without keys, steps marked 🔑 show a "needs a key" note instead, which is also correct behaviour.

Demo data lives in memory: **restarting `pnpm dev` clears patients you added.** The 4 seeded patients always come back.

---

## 1. Login and pages

| # | Do | Expect |
|---|---|---|
| 1.1 | Open `/` | Public page: headline, dashboard preview, 5 steps, safety |
| 1.2 | Open `/dashboard` without signing in | Sent to `/login` |
| 1.3 | Click **Continue as demo nurse** | Dashboard, "DEMO" badge, 4 patients |
| 1.4 | Open `/anything` | Branded 404 page |
| 1.5 | Phone width (DevTools, 375 px) | Nav shows icons, nothing scrolls sideways |

## 2. Discharge summary (seeded patient)

| # | Do | Expect |
|---|---|---|
| 2.1 | Dashboard → click **Asha K. (demo)** | Hospital-style summary, "Approved" chip |
| 2.2 | Look at ℞ Medicines | 5 rows, codes `1-1-1`, `1-0-1`, `1-0-0`; Pantoprazole says "Before food" |
| 2.3 | Look at "Return to hospital if" | Red section with 4 warning signs |

## 3. A1: intake

| # | Do | Expect |
|---|---|---|
| 3.1 | **New discharge** → Dictate → **Use sample** | Patient name, WhatsApp, Hindi and today fill in, each tagged "from dictation" |
| 3.2 | Change the name by hand, then type more text | Your name stays (hand edits win) |
| 3.3 🔑 | **Create draft** | About 15 s, then a summary with 3 medicines, wound care, warning signs, follow-up |
| 3.4 🔑 | Upload tab → a phone photo of a printed summary | A draft from the photo (Sarvam reads it, then OpenAI) |
| 3.5 | Upload a Word file | A draft; any Aadhaar number shows `[removed]` |
| 3.6 | Upload a `.exe` renamed to `.pdf` | "Upload a PDF, Word file, or a JPG, PNG or WEBP photo." |

## 4. A2: Excel list

| # | Do | Expect |
|---|---|---|
| 4.1 | New discharge → **Excel list** → **Download template** | `discharge-list-template.csv` |
| 4.2 | Import the template | "2 added as drafts" |
| 4.3 | Add a row with phone `12345`, import again | "1 row skipped · Row N: WhatsApp number is not a 10-digit Indian mobile" |
| 4.4 | Open one imported patient | "No plan yet" card + **Add the plan** button |

## 5. A3: check-ins

| # | Do | Expect |
|---|---|---|
| 5.1 | Dashboard patient rows | **Send day 1** on Asha, **Send day 3** on Meena, **Send day 7** on Kavya |
| 5.2 | Click **Send day 3** | Button disappears (sending to the family is Part B; for now it's only recorded) |

## 6. A4 + A5: flags, Called, escalation

| # | Do | Expect |
|---|---|---|
| 6.1 | Demo tools → Meena + **Fever + wound discharge** → Simulate | "Result: RED · R1"; a red card at the top of "Needs you now" with the reason and the family's words |
| 6.2 | Simulate **Redness, mild pain** for Asha | Amber card, below the red ones |
| 6.3 | Simulate **Emergency words** for Kavya | Red card, rule EMERGENCY |
| 6.4 | Simulate **All fine** | "Result: GREEN", no card |
| 6.5 | **Mark called** on a card | The card disappears; "Call now" count drops |
| 6.6 | Leave a red card for 2 minutes (demo window) | An "Escalated" chip appears (the server log shows `staff_alert_stub`) |

## 6b. A6: discharge card

| # | Do | Expect |
|---|---|---|
| 6b.1 | Open an approved patient → **Print discharge card** → **Create card** | Card with QR, WhatsApp number, `START XXXXXXXX`, warning signs, 108, 14555, follow-up date. No name or plan on it. |
| 6b.2 | **New code** | A different code (the old one is void) |
| 6b.3 | **Print** | Only the card prints (header and nav hidden) |
| 6b.4 | Scan the QR | Opens `/start/<code>`: a 404 until Part B builds the start page (B8) |

## 7. Security spot checks (DevTools console, signed in)

```js
// Each should return the status shown
await fetch('/api/intake/dictation',{method:'POST',headers:{'content-type':'application/json'},body:'{"x":1}'}).then(r=>r.status) // 400
await fetch('/api/flags/00000000-0000-4000-8000-00000000beef/called',{method:'POST'}).then(r=>r.status) // 404
await fetch('/api/checkins/abc/trigger',{method:'POST',headers:{'content-type':'application/json'},body:'{"day":1}'}).then(r=>r.status) // 404
```

Sign out, then run any of them again → `401`.

---

## Part A files

| Area | Files |
|---|---|
| Pages | `app/page.tsx` (public), `app/login/*`, `app/(staff)/layout.tsx`, `app/(staff)/dashboard/{page,live,checkin-button}.tsx`, `app/(staff)/intake/{page,intake-form,excel-import}.tsx`, `app/(staff)/confirm/[patientId]/page.tsx` |
| UI kit | `app/components/ui.tsx`, `app/components/icons.tsx` |
| API | `app/api/intake/{dictation,upload,excel}/route.ts`, `app/api/checkins/[patientId]/trigger/route.ts`, `app/api/flags/[id]/called/route.ts`, `app/api/escalation/run/route.ts`, `app/api/demo/simulate-reply/route.ts` |
| AI | `lib/ai/openai.ts` (default), `lib/ai/extract-plan.ts`, `lib/ai/schemas.ts`, `lib/ai/demo-extract.ts`, `lib/ai/quota.ts` |
| Intake | `lib/intake/{validate-upload,read-upload,parse-docx,parse-rows,patient-details,sanitize,notes}.ts`, `lib/ocr/sarvam-vision.ts` |
| Check-ins, flags | `lib/checkins/schedule.ts`, `lib/db/checkins.ts`, `lib/flags/{core,flags}.ts` |
| Display | `lib/text/dose-code.ts` (1-0-1 codes) |
| Demo | `lib/demo/{fixtures,store,canned}.ts`, `lib/stubs/part-b.ts` (**temporary**: replaced by Part B's real `startCheckin` and `sendStaffAlert`) |
| Tests | `tests/unit/*.test.ts` |

## Still open in Part A

| Item | Waiting on |
|---|---|
| Playwright end-to-end test (A7) | Your OK to add Playwright |
| Deploy (A8) | A Vercel account + Supabase project (steps in `SETUP.md`) |
