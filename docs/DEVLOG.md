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

## 13 Dec 2026: demo as one story

- Rewrote `docs/DEMO_STORY.md` after feedback that it was too tablet-heavy: now a relatable opening (the 9 pm discharge moment everyone has lived), the problem for doctor, nurse and family, the whole product as Lakshmi's journey (dictation + read-back, nurse rounds, QR + voice note, reminders, any-language questions with nurse hand-off, day-3 red card), and the tablet photo held back as the climax. First version: the whole demo told as one family's evening (medicine box at 9 pm → doctor speaks once → QR and voice note → tablet photo check → day-3 red card → close), with the tablet photo as the USP, a 60-second version and a pre-stage checklist. `docs/DEMO_PITCH.md` stays as the short version.

## 13 Dec 2026: patient name now picked up from any dictation

- Bug: on New discharge the Name field stayed empty unless the doctor said exactly "Patient name Xyz" with capital letters. Browser speech and Wispr often give lowercase text, and doctors say "Patient Ramesh Kumar, 45 year old…", "Discharge summary for Ramesh Kumar" or "patient name is lakshmi devi".
- Fix (`lib/intake/patient-details.ts`, `findName`): names are found by the words around them, in any case: "name / patient name / name of patient", a title (Mrs, Smt, Shri, Kumari…), then softer cues ("patient", "summary for", "this is"), then a name opening the dictation before a phone number or age. The name stops at the next detail word (WhatsApp, age, years, male, discharged, diagnosis…) or a number, and is title-cased. Words like "was admitted", "medicines" or "family" are never taken as a name, and every cue match is tried, not just the first.
- Tests: `tests/unit/dictated-name.test.ts` (15 phrasings plus 2 with no name). vitest 548 passed, tsc and eslint clean. Checked in the browser: a lowercase dictation filled "Ramesh Kumar" and the phone.

## 13 Dec 2026: read-back Stop button now stops

- Bug: pressing Stop during the read-back kept reading the next lines. Stop set a flag and cleared it again 0 ms later, but Chrome reports the cancelled line late (or never, so the 2-8 s guard timer fires), and by then the flag was already off.
- Fix (`app/(staff)/confirm/[patientId]/read-back.tsx`): every read-back gets a run number. Stop, Cancel and a new read bump it, so a late line end, a guard timer or a stale speech-recognition result from an old run does nothing. Cancel during the countdown now also stops the microphone.
- Checked in the browser with speech stubbed so the cut-off line never ends: 3 lines spoken at Stop, still 3 after 12 s; Read again restarts from the top and stops again. vitest 531 passed, tsc and eslint clean.

## 13 Dec 2026: read-back agent on the draft page, USP pitch
- **Read back to me** on the draft review page (`read-back.tsx`, `lib/text/read-back.ts`):
  - The browser reads the draft aloud to the doctor: diagnosis, each medicine with dose, times and days, allergy, warning signs, follow-up.
  - It then listens for one word. **"verified" / "approve" / "sahi hai"** starts a 3-second countdown with Cancel, then runs the same Approve & print as the button. **"edit"** stops and scrolls to the editor. **"repeat"** reads it again.
  - If the dose check flagged a medicine, voice approval is off and the doctor must press the button.
  - Each spoken line has a timeout, because Chrome sometimes never ends an utterance. The "still open" ref is re-armed after React's double effect in development.
  - Checked in the browser with stubbed speech: 11 lines read, "verified" started the countdown, Cancel kept the draft unapproved.
- `docs/DEMO_PITCH.md` rewritten as a 2.5-minute story built around the tablet-photo check (the mentor's favourite).

## 13 Dec 2026: database clean-up, future features list
- Deleted 5 older duplicate "Asha K" test patients from Supabase and kept the newest. Their plans, check-ins, flags, reminders and family links went with them (cascade). The other 10 patients are unchanged.
- `docs/FUTURE_FEATURES.md`: what is built or designed but blocked by cost or accounts:
  - a real WhatsApp number;
  - SMS (Twilio or DLT);
  - the emergency call ladder;
  - reminder templates;
  - an IVR for feature phones;
  - business verification;
  - the Android SMS gateway;
  - frequent crons.
  It also lists small unbuilt items, such as the reusable judge QR.

## 13 Dec 2026: demo prefill buttons, meal-time reminders
- **New discharge → Use demo summary:** fills the full Lakshmi Devi dengue discharge (all 8 checklist items), replacing the old C-section sample.
  - Checked in the browser: the draft made 4 medicines, all with reminder times (1-1-1, 1-1-1, 1-0-0, 0-0-1), sulfa allergy, follow-up 16 Dec, check-in days 1, 2, 3, 5, 7.
  - The "No daily WhatsApp reminder" warning no longer appears.
- **Fix:** a frequency that names only a meal ("before breakfast", "after dinner") now maps to that time of day. Before, "Pantop 40 before breakfast" got no reminder.
- **Nurse visits → Fill demo values** (`lib/nursing/demo-notes.ts`): a ready dictation per format (vitals, dengue, diabetic, cardiac, post-op, postnatal, wound, discharge note, SBAR; other formats get a vitals round). It goes through the same rules, and the nurse still checks the draft. Tests check that each one fills at least 4 fields.

## 13 Dec 2026: fix "Dictate or type the note first" in Nurse visits
- **Cause:** the browser speech recogniser kept the `onText` from the render where Dictate was pressed. Every phrase was appended to an empty note, so saying "done report" sent an empty note.
- **Fix:** the mic now calls the newest handler through a ref, and the note is built from a ref so phrases that arrive close together are all kept. "Done" on an empty note no longer tries to make a draft.
- Checked in the browser with simulated speech: two phrases plus "done report" made the dengue draft (NEWS2 and pulse pressure filled in), with no error.

## 13 Dec 2026: free SMS gateway, demo dictation
- Twilio's Dec 2026 trial gives no number of its own and locks custom message text, so it can't send our alerts without payment.
- Added a second SMS provider: **SMS Gateway for Android** (free, Apache-2.0). It sends from the hospital's own Android SIM through its cloud API (`/3rdparty/v1/messages`, Basic auth).
  - It is picked when `SMSGATE_USERNAME` and `SMSGATE_PASSWORD` are set; Twilio is still supported.
  - `/status` shows which provider is in use.
  - Setup steps are in `docs/ALERTS_SETUP.md`.
- Calls are still Twilio only and wait for a paid account.
- `docs/DEMO_DICTATION.md`: one patient (Lakshmi Devi, dengue) with the doctor's dictation, a normal and a worrying nurse round, and the family WhatsApp script. A unit test checks that the nurse round fills the dengue form.

## 13 Dec 2026: free questions, nurse hand-off, reply in the family's language
- **Reply in the language the family uses** (`lib/agent/reply-language.ts`):
  - Voice notes go to Sarvam with `language_code: "unknown"`, which detects the spoken language and returns `language_code` (`speechToTextDetect`, falling back to the saved language). Before this, Kannada spoken in a Hindi chat was transcribed and answered as Hindi.
  - Typed text is read from its script (Devanagari, Tamil, Kannada), then from common Latin-letter words. Short replies such as "no fever, pain 2" keep the chat language.
  - The reply follows the family, the switch is saved for scheduled messages, and a one-line note says "send LANGUAGE to change".
- **Free questions** (`lib/agent/qa-agent.ts`): "can she eat rice?", "when can I bathe?" and "missed a dose?" no longer restart the check-in.
  - A fenced model (OpenAI, low reasoning effort) answers from the nurse-approved plan and this illness only. It sorts each question as answer, needs_clinician, off_topic or symptom_report.
  - **Code check after the model:** any dose number, or a medicine or brand not in the plan, turns the answer into "ask the nurse".
  - Symptom reports still go to the check-in rules, and emergencies are caught before any of this.
  - If a check-in is still open, the pending question is asked again after the answer.
- **Nurse hand-off:**
  - Questions the model must not answer, and "talk to nurse/doctor" in 4 languages, create an amber "Question for you" card and send an SMS to the ward.
  - The family is told the question went to the nurse, with the ward number and 108.
  - The new **Reply to family** box on dashboard cards (`/api/flags/[id]/reply`) translates the nurse's words into the family's language and sends a voice note plus text (SMS if WhatsApp fails), then marks the card handled.
- Help text now lists "ask any question", "talk to nurse" and "speak in any language".
- Checked locally with signed simulated webhooks:
  - a Kannada question in a Tamil chat was answered in Kannada;
  - "Can I take Brufen?" was blocked by code and sent to the nurse;
  - a cricket question was declined;
  - the nurse reply was sent and the card closed.
- **Not yet checked:** language detection on a real voice note.
- Tests: 519 passing.

## 13 Dec 2026: Dr. Nair's clinical QA fixes + emergency calls
Reviewed against today's code first. Already fixed before this review: the async webhook with deduplication, reminders at three times of day, the 5-minute escalate endpoint, and the penicillin-allergy check.
1. **Check-in days by illness** (`lib/checkins/plan-schedule.ts`):

   | Illness | Days |
   |---|---|
   | Dengue | 1, 2, 3, 5, 7 |
   | Fracture | 1, 2, 3, 6, 9, 14 |
   | Surgery and C-section | 1, 3, 6, 9, 12, 15 |
   | Pregnancy | 1, 3, 7, 14 |
   | Heart and diabetes | 2, 5, 9, 14 |
   | Gastro | 1, 2, 4 |
   | Short fevers | Course end + 1 and + 4 |

   README, PRD and screens now agree.
2. **Follow-up plan tab** on the patient page:
   - every check-in day with its date and the questions in the family's language and in English;
   - status (sent, answered with its level, due today, not sent);
   - **Send day N** buttons;
   - the daily tablet reminder times (8 am, 1 pm, 8 pm).
3. **Emergency calls** (`lib/channels/voice-call.ts`, `lib/flags/call-ladder.ts`, `/api/voice/ack`):
   - On a red flag the family gets WhatsApp + SMS in their language (nurse will call; 108 for breathing trouble, fainting or heavy bleeding).
   - A Twilio phone call rings the on-call nurse at 10 min and the doctor at 20 min.
   - Pressing 1 acknowledges the alert (signed flag token) and stops further calls.
   - Dashboard chips show "Nurse rung", "Doctor rung" and "Answered alert call".
   - Migration 0013. Setup in `docs/ALERTS_SETUP.md`.
4. **Emergency words:** Kannada in both scripts (ede novu, tumba rakta, usiru kattu, prajne tappi…). Negation handling: "behosh nahi hua", "no chest pain" and "ede novu illa" are no longer red, while "behosh ho gayi, nahi uth rahi" stays red.
5. **Indian formulary** (`lib/text/formulary.ts`, about 60 brands to salts):
   - same salt twice (Dolo + Combiflam);
   - two NSAIDs together;
   - an NSAID or aspirin with dengue, kidney disease or pregnancy;
   - an antibiotic, steroid or antimalarial with no days;
   - thyroxine in mg instead of mcg;
   - allergy checks now see salts (Moxikind-CV → amoxicillin).

   All of these must be confirmed before approval. A pharmacist must review the table.
6. **Silent patient:** a dengue, surgery, C-section, pregnancy or fracture patient who doesn't answer an early (day 1-3) check-in for 24 h gets an amber card on the dashboard.
7. **Voice end-words:** "done", "bas" and "ho gaya" submit only as a sentence of their own. Every voice submit waits 2 s with a Cancel.
- Tests: 510 passing (formulary, negation, call ladder, silent patient, end-words, TwiML).

## 13 Dec 2026: business model doc
- `docs/BUSINESS_MODEL.md`: running cost (≈ ₹21 per patient before GST, ≈ ₹30 all-in; ≈ ₹0 fixed today, ≈ ₹4–5k a month once Vercel Pro and Supabase Pro are needed), pricing (₹600 a bed a month or ₹120 a discharge, ≈ 50–60% gross margin), India market (≈ ₹850 crore ceiling), competitors and how they charge, savings for hospitals and families, best-fit sectors.
- Listed removable files for the owner to approve (not deleted yet).

## 13 Dec 2026: real doctor's feedback (4 changes)
Feedback from a practising doctor after using the live app, and what changed:
1. **Day-by-day nurse chart.** Patient page → "Nurse chart" tab: a ward observation (TPR) chart, parameters down the side in the standard order (vital signs, intake/output, blood tests, code-worked scores, assessments) and each visit a column under its date, nurse initials at the foot. ▲/▼ mark out-of-range values. Prints on landscape A4 (14 visits per page, header rows repeat, patient particulars box, charge nurse / doctor sign lines) and exports a CSV that opens in Excel. `lib/nursing/flowsheet.ts` (pure, tested). Layout checked against TPR, I/O (shift totals) and MAR chart conventions before building.
   The single-report print is now a standard ward form: particulars box (name, ID, diagnosis, allergies, illnesses, diet), date and time, sections side by side, scores, alerts, nurse / checked-by / date-time signature lines.
2. **Complete discharge summary.** New `diet` field (food preference and diet advice) in the AI schema, prompt, editor, summary page, family WhatsApp summary and patient page. A live 8-item checklist under the dictation box ticks as the doctor speaks (diagnosis, medicines, long-term illnesses, allergies, food, wound care, when to come back, follow-up). The offline extractor now fills conditions, allergies and diet too. Diet lines the model copies into activity are removed by code.
3. **Voice agent.** Family sends **QUESTIONS** (or "सवाल पूछो", "ask questions") → the 3 most important questions for their illness, voice note + text, with "answer all three in ONE voice note". New care types with their own draft rulebooks: heart / BP, diabetes, loose motions / stomach infection (5 new answer fields, 4 languages). Replies are read by code as well as AI (`lib/agent/answer-rules.ts`: "no fever, pain 2", "1 no 2 no 3 yes", Hindi/Tamil/Kannada negations), so check-ins no longer loop when the AI is down. After scoring, the family gets "What we heard" (each answer, ⚠️ on worrying ones) and the ranked result 🟢/🟡/🔴. **REMINDER** sends the tablets due now with Taken buttons (or the day's list).
4. **Calmer patient and nurse screens.** Patient page: pinned strip (allergies, illnesses, diet, open problems), then tabs Overview (latest observations tiles, recovery, close follow-up) · Nurse chart · Medicines and visits · Notes and timeline. Nurse visits: two columns (work on the left, patient card + latest ward reports on the right), finished steps collapse to one line, formats as 3 "suggested" cards (most specific first) + search + grouped tabs instead of a 31-card wall.
Tests 466.

## 13 Dec 2026 (UI): calmer navbar
- Nav cut from 6 links + name + sign-out to 4 daily screens (Dashboard, New discharge, Nurse visits, Handover) in one pill group with the current page highlighted; icons only below md.
- Settings, Status and Sign out moved into an avatar account menu (closes on navigation, outside click, Escape).

## 13 Dec 2026 (later): SQL re-run safe, patient outcome, OPD hours in settings, original files kept
- Owner hit `relation "hospitals" already exists` pasting setup-all.sql on the live project. All migrations are now idempotent (`if not exists`, `drop policy if exists` before every policy, `add column if not exists`), and `supabase/upgrade.sql` (0006+) is generated for existing projects.
- **Migration 0012:** `patients.outcome` (recovered / referred / readmitted / lost_to_follow_up / lama / died), note, closed_at, closed_by; `hospitals.settings` jsonb.
- **Close follow-up** card on the patient page (status closed, messages stop, audit row) with Reopen.
- **OPD hours editable** on /settings (days, two sessions, slot length) and used by WhatsApp booking (`opdFromSettings`, `opdHoursFor`).
- **Original discharge document** stored in the private `patient-media` bucket on upload; listed with 10-minute signed links on the patient page.
- `docs/GO_LIVE_STEPS.md`: the owner's ordered steps. Tests 453.

## 13 Dec 2026: Nurse visits (31 dictated report formats), hospital settings, WhatsApp tablet photo (Sarvam)
- **Nurse visits `/nursing`:** pick patient (name or short ID), patient type (guessed from the diagnosis), then one of 31 formats (`lib/nursing/templates.ts`): TPR + NEWS2, NABH admission assessment, SOAP, FDAR, SBAR, care plan, I/O, MAR, pre-op, WHO surgical safety, post-op, dengue, diabetic, post-natal, labour, newborn, child, cardiac, GCS, ICU flow sheet, wound, Morse/Braden, VIP, transfusion, ER triage, OPD slip, injection register, day-care, dialysis, chemo, discharge note. Dictation is locked until a format is chosen, with a reminder after 15 s. "done report" ends dictation. Draft = rules extractor (`lib/nursing/extract.ts`) + AI fill checked field by field; scores (NEWS2, Morse, Braden, VIP, GCS, fluid balance, dengue pulse pressure) and red warnings by code (`lib/nursing/scores.ts`). Nurse edits, approves, saves (`nurse_reports`), prints. Saved reports show on the patient page.
- **Settings `/settings`:** hospital name, city, address, ward phone, WhatsApp number; admin-only (RLS policy). Header shows the hospital name.
- **WhatsApp tablet photo:** image webhook → queue (`audio_id = img:<id>`, no schema change) → Sarvam image chat (`gemma4`) and Sarvam Vision parse in parallel → code matches to the approved plan (brands → generics, 1-letter OCR slack) → answer from the plan only (+ fixed plain-word uses), translated, voice + text. Loose tablets are never identified by look; off-plan medicines get a "not on your list" warning. Design: `docs/MEDICINE_PHOTO_AND_NURSE_REPORTS.md`.
- **Migration 0011** (nurse_reports, hospital settings policy). Tests 452 (format-by-format dictation tests, photo matching tests).

## 12 Dec 2026 (late): top-2 feature research, shift handover sheet, plan-only medicine answers, WhatsApp go-live guide
- **Research** (`discharge-saathi-research/hackathon-final/TOP2-FEATURES.md`, ~20 new searches): top 2 = (1) nurse voice notes → ward shift handover that also shows home data (no Indian nurse-side voice tool found; EkaScribe/BHASHINI are doctor-side, Dragon Copilot nurses is US/Epic-only); (2) family voice note → code-owned answer (red alert, plan-only medicine answer, real OPD booking).
- **Shift handover** `/handover` (nav link): patients at home sickest first, I-PASS order: severity, summary (conditions, allergies, follow-up, flags passed dates), action list (open alerts, not-taken doses, ≥2 unanswered reminders, nurse handover items, booked visit), nurse notes of 24 h. Print with sign lines. `lib/db/handover.ts` batches the queries.
- **Medicine questions on WhatsApp** (`medicineQuestion` / `medicineAnswer` in `lib/text/medicine-chart.ts`): "paracetamol kab leni hai", "दवा कब लेनी है?" → voice + text built by code from the approved plan only. Symptom or emergency words skip it and go to the rules.
- **Docs:** `docs/WHATSAPP_GO_LIVE.md`: add a demo phone to the test number; real number, `/register`, Live mode, env and QR changes for everyone.

## 12 Dec 2026 (night): hospital features for the hackathon: dose reminders with buttons, voice booking, patient page, nurse notes
- **Research and debate first** (`discharge-saathi-research/hackathon-final/`): R1 top apps (REA repo inspected, not installed: its setup rewrites agent config and downloads a binary, and decompiling other apps is legally risky; public listings and 1,340 reviews used instead), R2 voice and weak spots, R3 demand by country, four debaters (economist, safety, judge, access). Decisions with numbers in `DECISIONS.md`. R3's "Penn texting cut readmissions 55%" is wrong (2024 RCT, n=4,736: RR 1.02); correction added.
- **Owner corrections:** hello is text only; teach-back quiz removed (`lib/agent/teach-back.ts` deleted); buttons only on medicine reminders; voice reads "/" as "or" in each language (`speakable(text, lang)`).
- **Medicine list in a medical format** (`lib/text/medicine-chart.ts`): AHRQ "My Medicines List" / Universal Medication Schedule: one block per medicine, "Morning: 1 tablet / Afternoon: no / Night: 1 tablet", "till 15 December" instead of "3 days", no emoji. Voice note groups medicines by time of day.
- **Per-dose reminders** (`/api/cron/reminders?slot=`, 08:00 / 13:00 / 20:00 IST): one message per time of day with Taken / Not taken buttons (`lib/agent/dose-reminders.ts`, `dose-store.ts`, table `dose_reminders`), until each course ends. Approved WhatsApp template when `WHATSAPP_REMINDER_TEMPLATE` is set (works outside 24 h), else interactive buttons. SMS only when WhatsApp fails (owner: no SMS if WhatsApp arrives).
- **Doctor booking by WhatsApp voice or text** (`lib/appointments/*`, table `appointments`): "doctor se milna hai kal subah" → voice note + list of free OPD slots → tap books the plan's follow-up doctor; cancel; day-before reminder; staff confirm / seen / no-show on the dashboard. Symptoms in the same message still go through the check-in rules.
- **Dashboard** reordered: alerts first, then patients at home with condition, Day N and a health colour from the latest reply. **Patient page** `/patients/[id]`: pinned conditions, allergies and open problems; recovery slider + wave; medicines table with end dates and dose taps; visits; timeline.
- **Nurse voice notes → printable report** (`lib/notes/*`, table `nurse_notes`): Wispr dictation → structured report (only what was said, empty = "Not stated", raw words kept) → nurse edits, signs, prints.
- **Safety:** plans carry `conditions` and `allergies`; allergy clash check (`allergyWarnings`); approve API refuses unconfirmed dose/allergy warnings (409). Fixed: "once weekly" was read as a daily morning dose (would have reminded a weekly medicine every day); "every 8/12 hours" now map to times of day; review page warns when a medicine gets no reminder.
- **Groq fallback** (`lib/ai/structured.ts`): OpenAI fails or has no key → Groq `openai/gpt-oss-120b` for text tasks. Claude fallback for plan extraction when `ANTHROPIC_API_KEY` is set.
- **Code review fixes:** slot ids must be exact (no milliseconds), one active booking per hospital slot (index changed in 0010), doctor name clipped to 120, list-refused fallback tells the family to call the ward, typed booking needs an approved plan, appointment status moves forward only, dose log newest first, Aadhaar stripped before the nurse-note model call, "Not taken" reply no longer claims the nurse was told.
- **Docs:** `docs/TWILIO_SETUP.md` (DLT sender ID + templates for India, `TWILIO_FROM_NUMBER`, WhatsApp template with 2 variables matching the code). HANDOVER updated.
- **Migration 0010** (dose_reminders, appointments, nurse_notes); `setup-all.sql` regenerated.
- **Checks:** 418 tests, lint, typecheck; preview in demo mode: dashboard order, patient page, nurse note draft → save, no console errors.

## 12 Dec 2026: alert budget, server red alerts, plan-based check-ins, teach-back, SMS backup, dose-guard
- **Research first:** `discharge-saathi-research/features/REPORT.md` ranks new features with sources (teach-back and dose-guard top; phone agent only as a narrow fallback).
- **Alert flood fixed:** surgery and C-section rulebooks re-tiered to the simulated v1 set (research E2: 74% of check-ins flagged → ~13-14%). Rules can now use `minDay` (pain ≥4 only from day 7) and `prev` (fever two check-ins running). Missed medicines alone no longer flag in any rulebook.
- **Check-ins follow the plan:** wounds/pregnancy on days 3, 6, 9, 12, 15 (E2b: 97% vs 82% infection detection); short courses the day after the longest course ends and 3 days later (`lib/checkins/plan-schedule.ts`). New `respiratory` care type asks fever, cough, breathing. Dashboard dots, review page and daily job use each patient's own days. Medicine reminders stay daily while each course runs.
- **Plain doses for families:** "Paracetamol — 1 tablet", never "500 mg" (`lib/text/patient-dose.ts`), in the WhatsApp card, daily reminders, spoken summary and SMS. Liquids, drops and insulin units stay as written.
- **New first messages after the QR scan:** hello → whole discharge summary as a voice note → neat card (tick grid 🌅 ✅ ☀️ ➖ 🌙 ✅, how many, food, days, dates as DD-MM-YYYY) → **teach-back** quiz (`lib/agent/teach-back.ts`; wrong answer → correct fact + amber `T1` flag for the nurse). Symptom questions come later on the plan's days (on discharge day there are no symptoms to ask about).
- **Red flags alert at once, from the server:** `createFlag` sends an SMS to the ward phone and every `receives_escalations` staff phone (first name, day, reason). The 2-hour re-alert (`escalateAllOverdue`) runs from the daily job, WhatsApp traffic, `GET /api/cron/escalate` and dashboards. Fixed a hidden bug: alerts read the ward phone through the user's session, which WhatsApp/cron calls don't have; now the admin client (`wardPhoneFor`, `alertPhonesFor`).
- **SMS backup for reminders** (`lib/agent/sms-backup.ts`, migration 0009): WhatsApp refuses → native-language SMS now; accepted but undelivered after 2 h (Meta status webhook) → SMS then.
- **Dose-guard** (`lib/text/dose-guard.ts`): code checks every dose against usual adult ranges (10x slips with "Did the doctor say 650 mg?", mg/g mix-ups, daily maximums). Red banner + highlighted rows on the review page; Approve asks the nurse to confirm.
- **Live login:** demo logins are shown and prefilled only in `DEMO_MODE`; the real-database login starts empty.
- **OpenAI:** `gpt-5-mini` was retired (chat completions 404 "deprecated"), so drafts were failing. Default is now `gpt-5.4-mini`; "minimal" effort maps to "none" on newer models (`effortFor`). Measured: dictation to draft 1.9 s (was 5.9 s).
- **WhatsApp "no reply" for a friend:** not a code bug. Meta's test number answers only its allowed list; steps for a real number are in HANDOVER §10. Send failures now log Meta's error code with a hint.
- **Migrations:** 0008 (check-in day 1-30, `conversations.teach`), 0009 (`outbound_sms_backup`). `setup-all.sql` regenerated.
- **Checks:** `pnpm verify` (410 tests) and `pnpm build` pass; preview in demo mode: dictation 201 in 1.9 s, dose banner shown, schedule "days 4 and 7" for a 3-day viral fever plan, red simulate → immediate staff alert logged, no console errors.

## 10 Dec 2026: one paper with the QR, faster dictation, WhatsApp queue, Wispr in the browser, audit
- **Independent audit:** `docs/AUDIT.md` covers architecture, security, scaling, reliability, cost per patient (~₹26, could be ~₹13-15) and a roadmap. **Read its two Critical items:** (1) the live login is prefilled with a real admin account; (2) red flags escalate only while a dashboard is open.
- **One step instead of three:** the review page's **Approve & print report** approves the plan, issues the join code and prints ONE report with the WhatsApp QR on it (`app/(staff)/confirm/[patientId]/report-print.tsx`). Approved plans show **Print report with QR** / **New QR + print**. `/card/<id>` now redirects to the report. A new print voids older unused codes in real mode too (was demo only; uses the admin client because staff have no UPDATE policy on `join_codes`).
- **Faster dictation:** typed or dictated text uses `reasoning_effort: "minimal"` (measured on gpt-5-mini: 7-8 s → 4-5 s, same fields on two test dictations). gpt-5-nano was 2 s but invented a duration and dropped dates, so not used. Scans and PDFs keep the configured effort.
- **WhatsApp inbound queue** (`lib/agent/inbound-queue.ts`, migration **0007_inbound_queue.sql**): the webhook saves every message first (Meta message id = key, so retries and second servers never double-handle), answers 503 if the database is down (Meta retries), then works through the queue. OpenAI/Sarvam/DB down → message stays pending and is retried 1 min → 5 min → 15 min → 1 h → 6 h (6 tries; the last try falls back to a polite reply). Retries also run from the dashboard's 30 s poll and the daily cron. After the first reply goes out nothing is retried (`ctx.commit()`), so no double replies. Text is cleared once handled; rows deleted after 7 days. Without the table (or in demo mode) the same queue runs in memory.
- **Repeat messages:** "Hi" (any language) or the same START code from one phone within 10 minutes gets one reply. START with an already-used code from the same phone now says "connected" instead of "code doesn't work". Emergency words are never skipped.
- **Wispr Flow in the website:** "Speak with Wispr" mic on New discharge (shown only when `WISPR_API_KEY` is set). Browser records 16 kHz WAV (max 2 min) → `POST /api/intake/transcribe` → Wispr REST API with the server-side key → text into the box (voice commands still submit). Key is not set yet; get one from Wispr's developer platform.
- **Benefits Q&A on WhatsApp:** PM-JAY / insurance / records / pharmacy questions are routed by code (`lib/benefits/intent.ts`) to the reviewed answers in `content/benefits/benefits.json`.
- **Demo mode:** patients now include dengue and appendix surgery, a red and an amber flag are seeded, the "Simulate family reply" tool is back (demo mode only) and uses the patient's own rulebook (was hard-coded to C-section); new "Dengue: gum bleeding" scenario.
- **Owner to do:** run `supabase/migrations/0007_inbound_queue.sql` (and 0006 if not yet) in Supabase → SQL Editor. Add `WISPR_API_KEY` in `.env.local` and Vercel to turn on the in-page mic.
- Tests: 362.

## 10 Dec 2026: daily reminder job back on
- Owner asked to turn WhatsApp reminders back on. Restored the cron in `vercel.json` (`/api/cron/checkins`, `30 3 * * *` UTC = 09:00 IST). Each phone still gets at most one check-in, one medicine and one visit reminder per run.
- To stop again: set `MESSAGING_PAUSED=true` in Vercel and redeploy or empty the crons list.

## 10 Dec 2026: one handover file for fresh sessions
- `docs/HANDOVER.md` rewritten so a new chat needs only this file plus the top DEVLOG entry: summary, current state, hard rules, how to run, every feature and how it works, data model, file map, env var names, deploy, open work, gotchas. Saves tokens versus continuing one long chat.

## 9 Dec 2026: slower motion demo (1:21)
- Replaced `public/media/discharge-saathi-motion.mp4` with the 81-second cut: every scene 1.55x slower for readability, Sarvam voices still at natural speed and in sync with their on-screen voice notes; new poster frame. README captions updated.

## 8 Dec 2026: no more reminder spam, saved check-in progress, editable draft plans
- **Reset:** the owner's phone was linked to 6 test patients (START codes from test cards). Those 6 are now `closed` in Supabase (nothing deleted; audit rows `patient_closed_test_reset`). Left: 1 approved, 2 drafts.
- **One message per phone:** the daily job goes newest patient first and sends each phone at most one check-in, one medicine reminder and one visit reminder per run, even if it is linked to several patients (`recipients(patient, skip)` in `lib/agent/whatsapp-agent.ts`). The 09:00 cron stays OFF in `vercel.json` until the owner turns it on.
- **STOP:** a family member can reply STOP / band karo / बंद करो (and Tamil, Kannada) to end all messages to that phone, for every patient it is linked to. Stored as a `patient_contacts` row with no WhatsApp opt-in (no schema change). START with a new card code turns that patient back on.
- **Check-in progress in Supabase:** new table `conversations` (migration `0006_conversations.sql`): answers so far, how many asks, done, language-menu time. No message text or voice. Until the migration is run, the app keeps using memory as before (logs `convo_table_missing` once). A finished check-in now also writes its answers, colour and completed time onto the open day-N `checkins` row, and the flag links to it.
- **Edit the draft plan (B1):** "Edit plan" on the review page for signed-in staff (nurse, doctor, admin; the demo doctor is admin). Medicines, procedure, follow-up date and place, care lists, notes. Only before approval; saving cleans input like AI output, clears the "check" marks and writes `plan_edited` to the audit log. `PUT /api/plans/[id]`, `lib/db/edit-plan.ts`, `app/(staff)/confirm/[patientId]/plan-editor.tsx`.
- **Owner to do:** paste `supabase/migrations/0006_conversations.sql` into Supabase → SQL Editor → Run.
- Note: the local preview (port 5340) reads the real Supabase project, because `.env.local` sets `DEMO_MODE=false`. Edits there change real rows.
- Tests: 335.

## 4 Dec 2026: daily reminder job off, messaging off switch
- The owner's phone was linked (by scanning test cards) to 6 active patients, so the 09:00 job sent ~15 voice + text messages a day. Removed the cron from `vercel.json` (crons: []).
- New env `MESSAGING_PAUSED` (default false): when true, nothing is sent (WhatsApp text/voice, SMS), incoming messages are ignored, and the cron returns early, so no OpenAI/Sarvam spend either. Turn reminders back on by restoring the cron entry.

## 2 Dec 2026: demo video plays from the live site
- GitHub won't play large repo videos ("we can't show files that are this big"). The MP4 moved to `public/media/` and is served by the site at /media/discharge-saathi-motion.mp4; the README links there. `routeAccess` allows only `/media/<name>.(mp4|jpg|png)` without login; Dockerfile now copies `public/`.

## 2 Dec 2026: longer voice notes, general hospital name
- Voice notes are as long as the task needs: Sarvam Bulbul takes up to 2,500 characters per request (measured: 1,572 chars = 127 s, 2,358 chars = 182 s). Text was cut at 1,500 and split at 1,400; now one note up to ~2,400 characters, so a full SUMMARY is one 1-3 minute note while a check-in question stays ~15 s. TTS timeout 30 s -> 90 s.
- Hospital renamed in the database to "Sunrise Multi-Speciality Hospital" (was "Sunrise Mother & Child Hospital"); demo hospital "Saathi Demo Hospital".

## 2 Dec 2026: care for every condition, SUMMARY and LANGUAGE on WhatsApp
- **Condition-aware check-ins:** `lib/agent/care.ts` picks the care type by code from the plan's own words (C-section, surgery, fracture, dengue, fever/malaria/typhoid, pregnancy, general). Each has its own questions in 4 languages and its own rulebook (`content/rules/*.json`; new ones are DRAFT until a clinician signs). 10 new answer fields (gum bleeding, vomiting, stomach pain, drowsy, breathless, numbness, swelling, baby moving less, vaginal bleeding, headache/vision).
- **SUMMARY:** the approved plan as plain sentences built by code (`summaryEnglish`), translated by Sarvam Translate (`sarvam-translate:v1`, better with medical words than mayura), read aloud in sentence-sized voice notes + text. Falls back to English if translation fails.
- **LANGUAGE:** menu or a language name (typed or spoken) switches and saves `patients.language`.
- Review page shows the Follow-up plan chip and the exact check-in questions. Extraction notes now start with the diagnosis.
- 5 new samples (dengue Hindi, malaria, appendix surgery, femur fracture, pregnancy Kannada). Tests: 313.

## 2 Dec 2026: motion demo in the repo
- `media/discharge-saathi-motion.mp4` (52 s, 1080p, 60 fps) + poster, linked at the top of the README. Built in code outside the repo (discharge-saathi-video: renderAt(t) HTML, synthesized soundtrack, real Sarvam voices that play only while their on-screen voice note plays).

## 2 Dec 2026: repositioned for every discharge
- Discharge-Saathi is for every patient going home (fever, malaria, dengue, stitches, surgery, serious injury, pregnancy) and whoever cares for them at home, not C-section only.
- Deck rewritten: dengue cold open with a caregiver, general stakes, market = about 6.5 crore discharges a year (NSS 75th round: 28 hospital stays per 1,000 people, plus 2.54 crore births) at Rs 199 = about Rs 1,300 crore; rollout = one hospital, 100 patients. Lint 100/100, PDF regenerated. Sources in deck/README.md.
- README: description, dictation examples (dengue, malaria, knee surgery), honest note that the first signed red/amber rulebook covers post-surgery wound signs; dengue, fever and other rulebooks are next.
- Landing page chip: "For every patient going home · any diagnosis".

## 2 Dec 2026: live on Vercel, voice fixed, System status page
- Live at https://discharge-saathi-iota.vercel.app (Meta webhook points there; ngrok no longer needed). Verified end to end from a real phone: START code → welcome, medicine table, Hindi voice note.
- Voice notes now also for Kannada (`chaitra_kn_conversation`) and English (`ishita_en_medical`); before, those languages got text only.
- Every reply logs `wa_reply` with `voice: sent | upload_failed | no_audio`; `tts_skipped` says why.
- New **Status** page (`/status`, staff only): live checks of Supabase, OpenAI, Sarvam, WhatsApp token expiry, number quality, where Meta's webhook points, the account-app link, Twilio and the cron secret, each with a Fix line.

## 1 Dec 2026: judge-friendly sign-in and guidance
- One sign-in form in every mode, prefilled with the demo doctor (admin); nurse login in a small note. Demo accounts `demo.doctor@example.com` (admin) and `demo.nurse@example.com` (nurse) live in the Sunrise hospital, so judges see real data. In demo mode (Docker, no keys) the same email and password open a demo session (`lib/demo/logins.ts`).
- Removed the demo-only "Simulate family reply" tool from the dashboard; added a hideable 4-step walkthrough and short hints on Approve, Create card, Send day N and Mark called.
- New discharge: Wispr Flow tip box (end with create draft / submit / done / bas) and a "Voice dictation detected" badge when text arrives in a burst. Loading screens on Create draft and Create card.
- WhatsApp now uses a never-expiring System User token.

## 30 Nov 2026 (11:30 PM): README diagrams
- README now opens with the system design diagram, the patient journey (sequence diagram) and a tech-and-tools table, plus links to the deck, test files and deploy guide.

## 30 Nov 2026 (11 PM): automatic reminders + Vercel deploy guide
- Daily job now also sends **today's medicines** (grouped morning / afternoon / night from the 1-0-1 codes, only courses still running) and the **doctor-visit reminder** the day before and on the day. Voice + text, 4 languages, built from the approved plan by code (`lib/agent/reminders.ts`).
- Check-in days stay 1, 3, 7, 14 (the database allows only those); the daily medicine reminder covers the days between.
- `docs/DEPLOY.md`: Vercel steps (env vars, Meta webhook, Supabase redirect). No ngrok once deployed.

## 30 Nov 2026 (late night): follow-ups really send, loading states
- "Send day N" now sends the check-in on WhatsApp (voice + text) to the mother and linked family (`sendCheckinPrompt` in `lib/agent/whatsapp-agent.ts`).
- Daily job `GET /api/cron/checkins` (Bearer `CRON_SECRET`) sends every due day-1/3/7/14 check-in; `vercel.json` runs it 09:00 IST. Outside the 24 h window WhatsApp needs approved templates.
- UI: buttons keep a spinner until the page refreshes (`useTransition`), `app/(staff)/loading.tsx` shows instantly on navigation, Back to dashboard moved to the top of review and card pages.

## 30 Nov 2026 (night): WhatsApp works end to end from a real phone
- "Hi" to the test number +1 555 182 6105 → Hindi voice note + text check-in arrived on the owner's phone.
- Fix was on Meta's side, not code: the WhatsApp account was linked only to Meta's own sample app. `POST /{WABA_ID}/subscribed_apps` linked our app; after that real messages reached the webhook.
- Fix: admins can now Mark called and print the card QR (both routes allowed only nurse/doctor and returned 403).
- Switched to a long-lived token (about 60 days) instead of the 24 h one.

## 30 Nov 2026 (evening): hands-free voice, readable WhatsApp, SMS fallback, samples, deck v2
- **Hands-free intake:** say it once and every field fills: name spoken first ("Priya Sharma, 98765…") now fills too. Ending with "create draft", "submit", "done" or "bas" submits by itself. The box refocuses when you come back to the window. Spoken dose codes ("one-zero-one") read as 1-0-1.
- **QR flow:** the card's QR opens WhatsApp with `START <code>` typed. The agent redeems the code (`redeemJoinCode`), links the phone as a family contact, sends a welcome, the medicine table and the first check-in question.
- **Readable WhatsApp:** `lib/agent/messages.ts` rewritten (bold titles, numbered questions, emoji markers, 4 languages); `lib/agent/plan-message.ts` builds the monospace medicine table. Voice notes read `speakable()` text.
- **SMS fallback:** `lib/channels/sms.ts` (Twilio). Used when a red WhatsApp reply fails, and for ward alerts in `sendStaffAlert`. New optional env vars `TWILIO_*`.
- **Test files:** `samples/` has made-up English and Hindi discharge summaries (PDF, phone-photo JPG, Word), an Excel/CSV discharge list with one bad row, a dictation script and WhatsApp test replies.
- **Deck v2:** every slide now has a plain explanation line, larger type (IBM Plex Sans, `corporate` style), no citation lines on slides (sources moved to `deck/README.md`). Lint 100/100 async.
- Tests: 275 passing (new: plan message table, speakable, name-first dictation, spoken dose codes).

**Rules that bite:** never commit `.env.local` or any key (the pre-commit hook blocks env files and key-shaped text; only `.env.example` with empty values is allowed); never push to `main`; no AI co-author lines (the hook blocks them); ask before adding a package; no PHI in logs; `stripAadhaar` on free text.

---

## Log (newest first)

### 2026-11-30 · docs/HANDOVER.md
- One file with the whole context for any new chat or model: rules, run, stack, file map, done, pending, gotchas.


### 2026-11-30 · `c4e99e5` WhatsApp voice agent, Approve, system-design slide; main updated
- **WhatsApp voice agent** (`lib/agent/*`, `app/api/whatsapp/webhook`):
  - **GET** handshake (constant-time verify token). **POST** checks Meta's signature over the raw body, answers 200 at once, and does the work in `after()`.
  - It finds the patient by the sender's WhatsApp number. Strangers get a generic reply with no data, and unapproved plans get "being prepared".
  - Voice notes are downloaded (only from Meta's CDN, max 5 MB) and transcribed with **Sarvam Saaras**.
  - OpenAI fills a strict yes / no / not-said form (`AnswerExtractionSchema`). `detectEmergency` and the signed rules decide red, amber or green.
  - It asks only for missing answers, at most twice, then amber.
  - Replies are fixed templates in 4 languages, as **Sarvam Bulbul MP3 voice + text**. Red and amber raise a dashboard flag.
  - Tested: live Sarvam TTS (MP3) → STT round-trip in Hindi; webhook handshake 200 / 403, unsigned POST 401. 9 new agent tests.
- **Approve** (minimal B1): an "Approve plan" button on the review page, `POST /api/plans/[id]/approve`. It sets `approved_by` + `approved_at`, patient → approved, writes `audit_log`, and is idempotent. A plan needs at least one medicine.
- **Deck:** slide 5 is now a **system-design diagram** (hospital → app with login gate, AI → strict form, Supabase, rules in code, voice agent → OpenAI, Sarvam, WhatsApp → family). Lint 100 async / 96 live (the diagram is meant to be studied). PDF regenerated.
- **main** fast-forwarded to `part-a`: the full app, Docker and README with every env var name and where to get its value.
- **Wispr Flow:** "Create your organization" is Wispr's team/API product. The app only needs the free Flow desktop app (see SUBMISSION.md).

### 2026-11-30 · `3c145fa` Round 2 submission kit: Docker, README, deck, WhatsApp check (`part-a`)
- **Docker:**
  - `Dockerfile` (multi-stage, Next.js `standalone`, non-root user, healthcheck), `docker-compose.yml` (no keys needed; optional `.env` at runtime) and `.dockerignore` (keeps every `.env*` out of the image).
  - `/api/health` (public). The production server was tested locally: health 200, home 200, `/dashboard` → login redirect, assets and security headers OK. Docker Desktop wasn't running, so `docker compose up` itself is still to be run.
- **README rewritten for judges:** one-command run, plus the env var table with names, purpose, where to get each value and whether it's secret. **Never values.**
- **WhatsApp:** a read-only Graph API check confirmed the token and phone-number ID ("Test Number" +1 555-182-6105, quality GREEN). The hospital's `whatsapp_display_e164` is set to `+15551826105`, so cards print it. No message was sent.
- **Idea deck** (`deck/`): 10 slides with the attention-deck method, lint **100/100** async and live, grayscale-checked.
  - Covers problem, solution, how it works (flow diagram), why it holds up, bottom-up market (54 lakh C-sections/yr, ₹108 cr at ₹199/mother), dependencies with cost and fallback, rollout and GTM, and the ask.
  - Every number is sourced. PDF in `deck/Discharge-Saathi-deck.pdf`.
- `docs/SUBMISSION.md`: checklist, what you must do (repo public, merge to main, record the video), and a 3-minute shot list.

### 2026-11-30 · `2308158` Voice-first intake (Wispr Flow at the centre), 4x faster extraction (`part-a`)
- **Checked your real setup** (read-only):
  - Hospital "Sunrise Mother & Child Hospital" with Mahendar (admin, alerts); 1 auth user who has signed in successfully.
  - All tables reachable (0005 worked); no patients yet.
- **Decision (D14), Wispr Flow is the main input:**
  - The page opens with the cursor already in one big dictation box, so the doctor holds the Flow key and speaks. No clicking into fields.
  - A live **Heard** strip shows name, WhatsApp, language, discharge date and medicines as they speak. **Ctrl+Enter** submits.
  - The patient fields are folded away as an optional "Check or correct details".
- **Server reads the patient details from the same words:** the one AI call now returns the plan *and* name / phone / language / date (`IntakeExtractionSchema`).
  - `resolvePatient()` (6 tests) picks typed > heard > AI, and validates every value in code.
  - If the name or number is still missing, a 422 asks the doctor to *say it* ("I didn't catch the family's WhatsApp number…") and highlights the box. Nothing is saved until both are known.
- **Speed:** `OPENAI_REASONING_EFFORT=low` (new setting) cut OpenAI time from 31.5 s to 7.9 s on the same dictation.
- **Accuracy:** weeks and months become days ("3 months" → 90); relative follow-ups are worked out from the discharge date ("after one week" → 06 Dec).
  - Tested live: the name the keyword parser missed was filled by the AI.
- **Port clash fixed:**
  - Claude's preview now builds into `.next-preview` (`NEXT_DIST_DIR`) and runs in **demo mode** (launch env).
  - Your `pnpm dev` on :3000 and the preview on :5340 run side by side, and Claude's tests never write to your real database.
- Tests: 260.

### 2026-11-30 · `d2df0f7` Login-first route guard, Supabase setup fixes (`part-a`)
- **Your error 1, `Invalid path specified in request URL`:** `NEXT_PUBLIC_SUPABASE_URL` ended in `/rest/v1/`.
  - Fixed that one line in `.env.local`. The app (`env.ts`) and `scripts/admin.mjs` now keep only the origin, so it can't recur.
  - The admin script now prints errors cleanly instead of crashing Node on Windows.
- **Your error 2, `permission denied for table hospitals`:** newer Supabase projects don't grant API access to tables made in the SQL Editor.
  - New migration `0005_api_grants.sql`: `service_role` (server) gets full access; `authenticated` (staff) gets select/insert/update, still limited by RLS to their hospital; `anon` gets nothing. It's in `setup-all.sql` too. **Run 0005 once in the SQL Editor.**
- **Login before anything (D13):** `proxy.ts` is now the front door, with the rules in `lib/auth/route-access.ts` (deny by default, 24 tests).
  - Public: `/`, `/login`, `/privacy`, `/terms`, `/auth/*`, `/start/*`. Self-authenticating: the WhatsApp webhook and family link APIs.
  - Every other page → `/login?next=…`; every other API → 401. Real mode verifies the Supabase session (`getUser`) on each request.
  - After sign-in (demo, email or Google) you go back to the page you wanted (`safeNextPath`).
  - If a session ends mid-task, any 401 from the page's own requests sends you to sign in (`goToLoginIfSignedOut`).
  - Tested live in real mode: `/dashboard`, `/intake`, `/card/…` and unknown pages redirect; staff APIs give 401; public pages give 200; the login screen shows "Please sign in to continue".
- Tests: 254.

### 2026-11-30 · `4c7c348` Google sign-in, one-paste DB setup, full go-live guide (`part-a`)
- **Google sign-in (D12):** `/auth/google` → Supabase OAuth (PKCE) → `/auth/callback`.
  - Only people with a `staff` row get in. Any other Google account is signed straight out with "not registered as hospital staff".
  - It's a plain link, not a form, so our CSP `form-action` rule still holds. `safeNextPath` blocks open redirects (11 tests).
  - Off in demo mode. Login errors show as a clear banner.
- `pnpm admin staff … --google` creates a Google-only login (no password). `pnpm admin` is a shortcut for `node --env-file=.env.local scripts/admin.mjs`.
- **One paste for the database:** `supabase/setup-all.sql` (generated by `pnpm db:setup-sql` from migrations 0001–0004).
- `docs/GO_LIVE.md` rewritten with exact click paths:
  - Supabase keys; Google Cloud OAuth client + Supabase provider + redirect URLs; hospital and staff.
  - Starting the app and an 8-test real-data checklist.
  - Meta WhatsApp: app, test number, 5 test recipients, env values, webhook via cloudflared, permanent token, verification and templates.
- `NEXT_PUBLIC_SITE_URL` added to `.env.example`.
- Not tested live yet: needs your Supabase project (real mode can't start without its keys). Tests: 230.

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
