# Go live: real database, real logins, real numbers

| Step | What | Time |
|---|---|---|
| 1 | Supabase project + 3 keys | 5 min |
| 2 | Create the tables (one paste) | 2 min |
| 3 | Google sign-in (optional, recommended) | 10 min |
| 4 | Your hospital + staff logins | 3 min |
| 5 | Start the app, sign in, test with real data | 15 min |
| 6 | Meta / WhatsApp Cloud API | 30 min + Meta review |

> **Keys go only in `.env.local`**: never in chat, screenshots or git. The pre-commit hook blocks env files and key-shaped text.

---

## 1. Supabase project + keys
1. Go to **https://supabase.com** → **Start your project** → **Continue with GitHub**.
2. **New project**:
   - **Name:** `discharge-saathi`
   - **Database password:** click **Generate**, then save it in your password manager
   - **Region:** **South Asia (Mumbai)**, so data stays in India
   - Click **Create new project** and wait about 2 minutes.
3. Left sidebar → **Project Settings** (gear) → **Data API** → copy the **Project URL**. Keep only `https://<ref>.supabase.co`, **without** `/rest/v1/` (the app now strips it anyway).
4. **Project Settings → API Keys**:
   - **Publishable key** (`sb_publishable_…`) → copy
   - **Secret keys** → **Reveal** → copy (`sb_secret_…`)
5. Open `.env.local` in the project folder and set:

```
NEXT_PUBLIC_SUPABASE_URL=https://<your-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

The **secret** key can read and change everything, bypassing all access rules. It stays on the server and in `.env.local` only.

## 2. Create the tables: one paste
1. Supabase → **SQL Editor** → **+ New query**.
2. Open `supabase/setup-all.sql` in the project, select all, copy, paste, and click **Run**.
3. Expect **Success. No rows returned**. If anything errors, send me just the error line.
4. Check **Table Editor**: you should see `hospitals`, `staff`, `patients`, `plans`, `checkins`, `flags`, `patient_contacts`, `join_codes` and more.
5. **Don't run `supabase/seed.sql`** here: it adds demo patients.

## 3. Google sign-in (staff only)
Only people you register in step 4 can get in. A random Google account gets "not registered as hospital staff".

**3a. Google Cloud: create the OAuth client**
1. Go to **https://console.cloud.google.com** → top bar project picker → **New project** → `discharge-saathi` → **Create**.
2. ☰ → **APIs & Services → OAuth consent screen** (or **Google Auth Platform → Branding**):
   - App name `Discharge-Saathi`, user support email = yours, developer email = yours → **Save**
   - **Audience:** **External**, publishing status **Testing**. Under **Test users**, **+ Add users**: your Gmail and your teammate's.
3. **APIs & Services → Credentials** → **+ Create credentials → OAuth client ID**:
   - Application type **Web application**, name `discharge-saathi-web`
   - **Authorized redirect URIs → + Add URI:** `https://<your-ref>.supabase.co/auth/v1/callback` (your Project URL + `/auth/v1/callback`)
   - **Create**, then copy the **Client ID** and **Client secret**.

**3b. Supabase: turn on Google**
1. Supabase → **Authentication → Sign In / Providers → Google** → **Enable**.
2. Paste the **Client ID** and **Client secret** → **Save**.

**3c. Supabase: allowed redirect URLs**
1. **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs → Add URL:** `http://localhost:3000/auth/callback` (later also `https://<your-vercel-domain>/auth/callback`)
2. **Save.**

The Google client secret goes into Supabase only. The app never needs it.

## 4. Your hospital + staff logins
In a terminal in the project folder:

```powershell
pnpm admin hospital --name "Your Hospital Name" --whatsapp +91XXXXXXXXXX --ward +91XXXXXXXXXX --city Bengaluru
```

Copy the **hospital id** it prints. Then add each person with their real email:

```powershell
pnpm admin staff --hospital <hospital-id> --email you@gmail.com --name "Your Name" --role admin --alerts --google
```

| Flag | Meaning |
|---|---|
| `--role` | `nurse` · `doctor` · `admin` |
| `--google` | Google-only login: no password, they use **Continue with Google** with that exact email |
| *(no `--google`)* | Email + one-time password, printed **only in your terminal** |
| `--alerts` | Gets red-flag escalation alerts |
| `--phone +91…` | For WhatsApp alerts (once Part B sends them) |

Check with `pnpm admin list`.

## 5. Start the app and sign in

**5a. Switch to real mode:** in `.env.local`:

```
DEMO_MODE=false
```

**5b. Start (one command runs the frontend and backend together):**

```powershell
pnpm dev
```

Open **http://localhost:3000/login**. You'll see **Continue with Google** and the email form; the demo button is gone.

**5c. Test with real data.** Until a legal review and patient consent: real phone numbers only of people who agreed (you, your teammate), and made-up patient names.

| # | Test | Expect |
|---|---|---|
| 1 | **Continue with Google** with your registered Gmail | Dashboard, your name top right, no DEMO badge |
| 2 | Google with an *unregistered* Gmail | "This Google account isn't registered as hospital staff" |
| 3 | Email + wrong password | "Email or password is wrong." |
| 4 | **New discharge** → dictate with *your own* WhatsApp number | Draft saved. Supabase **Table Editor → patients** shows the row |
| 5 | **Excel list** with 2–3 consenting numbers | Rows in `patients`, plans with "No plan yet" |
| 6 | Upload a photo of a printed (made-up) summary | Fields extracted, the row in `plans` has `source = upload` |
| 7 | Create a 2nd hospital + staff (step 4), sign in as them | They see none of hospital 1's patients |
| 8 | Sign out, open `/dashboard` | Sent to `/login` |

**Waits for Part B:** approving a plan (B1). Without it, real check-ins, the discharge card and flags can't start. Sending voice notes and WhatsApp messages is also Part B (B2, B5, B7).

## 6. Meta / WhatsApp Cloud API
Start now: Meta's checks take time, and Part B (B7) plugs these values in.

**6a. Developer account + app**
1. Go to **https://developers.facebook.com** → **Get started**, log in with Facebook, and verify your phone.
2. **My Apps → Create app** → use case **Connect with customers through WhatsApp** → **Next**.
3. Create or select a **Business portfolio** (your name or org) → **Create app**.

**6b. Test number + your real numbers**
1. In the app: **WhatsApp → API Setup**. Meta gives you a **test phone number** for free.
2. Under **To → Manage phone number list**, add up to **5** real numbers (yours, your teammate's) and enter the code each one receives on WhatsApp.
3. Click **Send message** (the `hello_world` template) to your number. If it arrives, the setup works.

**6c. Values for `.env.local`**

| Variable | Where to get it |
|---|---|
| `WHATSAPP_PHONE_NUMBER_ID` | **WhatsApp → API Setup → Phone number ID** (not the phone number itself) |
| `WHATSAPP_ACCESS_TOKEN` | Same page, **Temporary access token** (expires in 24 h; permanent token in 6e) |
| `WHATSAPP_APP_SECRET` | **App settings → Basic → App secret → Show** |
| `WHATSAPP_VERIFY_TOKEN` | Make one up: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"` |

Also put the test number on your hospital: Supabase **Table Editor → hospitals → `whatsapp_display_e164`** = the test number in `+1…` / `+91…` form. The discharge card prints it.

**6d. Webhook (when Part B's B7 is ready)**
1. Give your laptop a public URL: `cloudflared tunnel --url http://localhost:3000` → copy the `https://….trycloudflare.com` address.
2. **WhatsApp → Configuration → Webhook → Edit**:
   - Callback URL: `https://….trycloudflare.com/api/whatsapp/webhook`
   - Verify token: your `WHATSAPP_VERIFY_TOKEN`
   - **Verify and save**, then **Manage → subscribe to `messages`**.

**6e. Permanent token (before demo day)**
1. **https://business.facebook.com** → **Settings → Users → System users → Add** (Admin).
2. **Add assets** → your app → full control.
3. **Generate new token** → choose your app → permissions `whatsapp_business_messaging` + `whatsapp_business_management` → set it as `WHATSAPP_ACCESS_TOKEN`.

**6f. Before any real patient**
- **Business verification** in Business Manager (documents about the business) and your own number registered in place of the test number.
- **Message templates** approved (**WhatsApp Manager → Message templates**): the first message to a family must be an approved template, e.g. `discharge_welcome` in Hindi, Tamil, Kannada and English.
- A family's opt-in recorded (the discharge-card `START` code does this).

---

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `Invalid path specified in request URL` | The URL has `/rest/v1/` on the end | Use only `https://<ref>.supabase.co` (fixed automatically now) |
| `permission denied for table …` | New Supabase projects don't grant API access to SQL-created tables | Run `supabase/migrations/0005_api_grants.sql` in the SQL Editor (already inside `setup-all.sql` for new projects) |
| Google: "isn't registered as hospital staff" | No `staff` row for that email | `pnpm admin staff … --email <that email> --google` |
| Google: `redirect_uri_mismatch` | The Google client is missing the Supabase callback | Add `https://<ref>.supabase.co/auth/v1/callback` in Google Cloud → Credentials |

## Before any real patient (not optional)
- [ ] A clinician signs `content/rules/c-section.json` (marked DEMO today)
- [ ] Legal review of `/privacy` and `/terms`; a real grievance email
- [ ] Consent recorded for every patient
- [ ] OpenAI and Sarvam data terms checked (DECISIONS D8, D10)
- [ ] Supabase backups on (**Project Settings → Database → Backups**)
- [ ] The Google OAuth app moved from Testing to In production (or test users kept current)
- [ ] Everything in `LAUNCH.md` ticked
