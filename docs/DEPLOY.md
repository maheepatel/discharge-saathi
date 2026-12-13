# Deploy (Vercel): runs 24/7, no ngrok

Vercel gives the app a permanent `https://…vercel.app` address, runs the daily reminder job by itself, and needs no laptop or ngrok.

## 1. Import the repo (5 min)
1. Go to vercel.com and sign in with GitHub.
2. **Add New → Project → Import** `maheepatel/discharge-saathi`. Production branch: `main`.
3. Leave the build settings as detected (Next.js, `pnpm build`).

## 2. Environment variables (Project → Settings → Environment Variables)
Copy every value from your `.env.local`, with these changes:

| Name | Value on Vercel |
|---|---|
| `DEMO_MODE` | `false` |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-project>.vercel.app` |
| `CRON_SECRET` | a long random string (Vercel sends it to the daily job) |
| `DEMO_SESSION_SECRET` | a long random string (keeps QR join codes valid across servers) |

Then **Deployments → Redeploy** so the values take effect.

## 3. Point the outside services at the new address
- **Meta:** WhatsApp → Configuration → Webhook → Edit. Callback URL `https://<your-project>.vercel.app/api/whatsapp/webhook`, same verify token. ngrok is no longer needed.
- **Supabase (Google sign-in):** Authentication → URL Configuration. Site URL = the Vercel address; add `https://<your-project>.vercel.app/auth/callback` to Redirect URLs.

## 4. Check
- `https://<your-project>.vercel.app/api/health` returns `{"ok":true}`.
- Sign in, then send "Hi" from a test phone.
- The daily job (09:00 IST, `vercel.json`) sends due check-ins (each patient's own days), today's medicines and the doctor-visit reminder. Run it once by hand:
  ```powershell
  Invoke-RestMethod -Uri "https://<your-project>.vercel.app/api/cron/checkins" -Headers @{ Authorization = "Bearer <CRON_SECRET>" }
  ```

## Known limits
- Conversation state is kept in server memory. On Vercel a long back-and-forth can restart the questions; one reply with all answers always works. Moving it into the database is the next step.
- WhatsApp only allows business-started messages (reminders, check-ins) within 24 h of the family's last message, until Meta approves message templates.
- The test number can only message the up-to-5 numbers in API Setup → To.
