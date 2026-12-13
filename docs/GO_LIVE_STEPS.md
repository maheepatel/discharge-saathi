# Get the live app working (for a real doctor's feedback)

Do these in order. Nothing needs deleting.

## 1. Supabase database (fixes "relation hospitals already exists")

That error came from pasting `setup-all.sql` into a project that was already set up. Every migration is now safe to re-run, but use the short file:

1. Open the repo file **`supabase/upgrade.sql`** (migrations 0006–0012 only) and copy all of it.
2. Supabase → your project → **SQL Editor → New query** → paste → **Run**.
3. Expect "Success. No rows returned". Running it again is harmless.
4. Only for a brand-new empty project: paste `supabase/setup-all.sql` instead (also safe to re-run now).
5. Never run `supabase/seed.sql` on the real project (demo patients only).

What it adds: conversations, inbound queue, check-in days, SMS backup, dose log, appointments, nurse notes, **nurse reports**, **hospital settings** (name, address, OPD hours) and **patient outcome** (recovered, referred…). The storage bucket `patient-media` (original discharge files) comes from 0001; if Storage shows no `patient-media` bucket, run `supabase/setup-all.sql` once.

## 2. Make yourself the hospital admin

Settings can be changed only by an `admin`. In Supabase → **Table editor → staff** → your row → set `role` to `admin` → Save. (Doctors stay `doctor`, nurses `nurse`.)

## 3. Vercel environment variables

Vercel → project → **Settings → Environment Variables**:

| Name | Value |
|---|---|
| `OPENAI_MODEL` | `gpt-5.4-mini` (or delete it; that is the default) |
| `DEMO_MODE` | `false` |
| `MESSAGING_PAUSED` | `false` |
| `CRON_SECRET` | any long random text (reminders and daily jobs need it) |
| `SARVAM_API_KEY` | already set (voice, translation, photo reading) |
| `GROQ_API_KEY` | optional backup AI |

Then **Deployments → ⋯ → Redeploy** (env changes apply only to new deployments).

## 4. In the app (5 minutes)

1. Sign in → **Settings**: hospital name, city, address, ward phone (gets red-alert SMS), WhatsApp number on QR cards, OPD days and hours → **Save settings**.
2. **Status** page: every line green.
3. Try one patient end to end: **New discharge** → upload or dictate → **Approve** → print → scan the QR with the demo phone → send `START <code>`.
4. **Nurse visits** → pick the patient → pick a format → dictate → **Make draft** → check → **Approve and save** → see it on the patient page.
5. When the patient is fully recovered: patient page → **Close follow-up → "Recovered, fit: discharged from follow-up"**. Messages to the family stop. **Reopen** undoes it.

## 5. WhatsApp

- Demo phone: add it to Meta's test-number list (`docs/WHATSAPP_GO_LIVE.md` part A).
- Judges / any phone: real number + app in Live mode (part B).

## What the patient record now keeps

Plans (every version), approvals, check-ins with colour, alerts and calls, dose replies, visits, nurse voice notes, **nurse reports (31 formats)**, **original discharge document**, earlier stays, and **the outcome** with date and note.
