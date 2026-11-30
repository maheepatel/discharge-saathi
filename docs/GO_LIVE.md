# Go live: real logins, real numbers, real data

Moves the app from demo mode to a real database with real staff emails and real WhatsApp numbers. About 30 minutes for steps 1–4. WhatsApp (step 6) takes longer because Meta has to approve things, so start it early.

> **Keys:** only ever in `.env.local` (and later in Vercel's settings). Never in chat, screenshots or git. A pre-commit hook blocks env files and key-shaped text, but stay careful anyway.

## 1. Create the database (Supabase, Mumbai)
1. Go to **supabase.com** → **Sign in with GitHub** → **New project**.
2. Fill in:
   - Name: `discharge-saathi`.
   - **Region: South Asia (Mumbai)**, so data stays in India.
   - A strong database password, saved in a password manager.
3. Wait about 2 minutes for it to start.
4. **Project Settings → API Keys**, then copy three things into `.env.local`:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
   SUPABASE_SECRET_KEY=sb_secret_…
   ```

   The **secret** key can read everything. It is server-only; never expose it to a browser.

## 2. Create the tables (once)
1. In Supabase, open **SQL Editor** → **New query**.
2. Paste and **Run** each file in this order, one at a time:
   1. `supabase/migrations/0001_init.sql`
   2. `supabase/migrations/0002_identity_and_whatsapp.sql`
   3. `supabase/migrations/0003_more_languages.sql`
   4. `supabase/migrations/0004_hospital_contact.sql`
3. Each should end with **Success. No rows returned**. If one fails, stop and send me the error line (not your keys).
4. **Don't run `supabase/seed.sql`** on a real project: it only adds demo patients.

## 3. Create your hospital and staff logins
In your own terminal, in the project folder:

```powershell
node --env-file=.env.local scripts/admin.mjs hospital --name "Your Hospital Name" --whatsapp +91XXXXXXXXXX --ward +91XXXXXXXXXX --city Bengaluru
```

It prints the hospital **id**. Then create one login per person, with their **real work email**:

```powershell
node --env-file=.env.local scripts/admin.mjs staff --hospital <id> --email you@example.com --name "Your Name" --role nurse --alerts
```

- `--role`: `nurse`, `doctor` or `admin`.
- `--alerts`: this person gets red-flag escalation alerts. Add `--phone +91…` for WhatsApp alerts later.
- The one-time password shows **only in your terminal**. Give it to the person yourself, and they change it after the first sign-in.
- Check everything with `node --env-file=.env.local scripts/admin.mjs list`.

## 4. Switch the app to real mode
In `.env.local`:

```
DEMO_MODE=false
```

Restart `pnpm dev`. The login page now asks for **email + password**; the demo button is gone. Sign in with the account from step 3. With no patients yet, the dashboard is empty.

## 5. Test with real data, safely
Until there's a legal review and patient consent, use **real phone numbers of people who agreed** (you, your teammate, family) and **made-up patient names**.

| Test | What to do |
|---|---|
| Real login | Sign in with your email, then sign out |
| Wrong password | Gives "Email or password is wrong." (same message for any failure) |
| Intake | Dictate a made-up summary with *your own* WhatsApp number |
| Excel | Import 2–3 rows with consenting numbers |
| Hospital isolation | Create a second hospital + staff (step 3); each sees only its own patients |
| Supabase table view | **Table Editor → patients**: rows exist, phones are full E.164, no Aadhaar anywhere |

What doesn't work in real mode yet (Part B):
- Approving a plan (B1). Until then, check-ins, the discharge card and flags need an approved plan.
- Sending voice notes and check-ins (B2, B5).
- WhatsApp (B7).

## 6. WhatsApp Cloud API (start now; Part B wires it up)
1. Go to **developers.facebook.com** → log in → **My Apps → Create app** → use case **Connect with customers through WhatsApp**. Create or choose a business portfolio.
2. Go to **WhatsApp → API Setup**. Meta gives a **test number** and a **temporary token** (it expires every 24 h).
3. Under **To**, add up to **5 real numbers** (yours, your teammate's) and enter the code each one receives.
4. Copy the values into `.env.local`:

   ```
   WHATSAPP_PHONE_NUMBER_ID=…        # API Setup page
   WHATSAPP_ACCESS_TOKEN=…           # temporary token (for a lasting one: System User token, step 6)
   WHATSAPP_APP_SECRET=…             # App settings → Basic → App secret
   WHATSAPP_VERIFY_TOKEN=…           # make up 32+ random characters
   ```

5. Put the test number's display form on the hospital:

   ```powershell
   node --env-file=.env.local scripts/admin.mjs list
   ```

   Then set `whatsapp_display_e164` in **Table Editor → hospitals**. Later: your own verified business number.
6. **Permanent token:** **Business Settings → Users → System users → Add** → assign the app → **Generate token** with the `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
7. **Before any real patient:** verify the business in Meta Business Manager and get message templates approved. Business-initiated messages need an approved template.

## 7. Before any real patient (not optional)
- [ ] A clinician signs `content/rules/c-section.json` (it's marked DEMO)
- [ ] Legal review of `/privacy` and `/terms`; a real grievance email
- [ ] Consent recorded for every patient
- [ ] OpenAI and Sarvam data terms checked (DECISIONS D8, D10)
- [ ] Supabase backups on (**Project Settings → Database → Backups**)
- [ ] Every item in `LAUNCH.md` ticked
