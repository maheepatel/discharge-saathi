# Final changes: what to do, step by step

Three things: (1) judges run it with `docker compose up`, (2) a WhatsApp token that never expires, (3) demo doctor and nurse logins for judges. Do them in this order. Each step says how to check it worked.

---

## 1. Docker: judges run one command

Already in the repo: `Dockerfile`, `docker-compose.yml` (port `3000:3000`), `.env.example`. With no `.env` file the app starts in **demo mode** (made-up patients, no keys needed).

**On this PC Docker can't start yet:** Docker Desktop needs WSL, which isn't installed. Fix once: open **PowerShell as Administrator**, run `wsl --install`, restart the PC, then open Docker Desktop. (A fresh clone was already tested without Docker and with no keys: it starts and shows the app.)

**Test it yourself once:**
1. Open **Docker Desktop** and wait until it says "Engine running".
2. In PowerShell:
   ```powershell
   cd "D:\Vibe coing apps"
   git clone https://github.com/maheepatel/discharge-saathi.git judge-test
   cd judge-test
   docker compose up --build
   ```
3. Open http://localhost:3000, click **Sign in**, then a demo button. You should see the dashboard.
4. Stop with `Ctrl+C`, then `docker compose down`.

**If the build fails:** copy the last 20 lines of the error into a new chat. Common causes: Docker Desktop not running, or port 3000 already used by `pnpm dev` (stop it first).

---

## 2. WhatsApp token that never expires

The token from **API Setup → Generate access token** expires in about 24 hours. The token in `.env.local` expired on 30 Nov 2026, 11:30 PM IST. Replace it with a **System User token**, which never expires:

1. Go to **business.facebook.com → Settings** (gear) → **Users → System users → Add**.
   - Name: `discharge-saathi-bot`, role: **Admin**. Create.
2. Select it → **Assign assets**:
   - **Apps** → your app → turn on **Full control**.
   - **WhatsApp accounts** → your WhatsApp account → **Full control**.
   - Save.
3. Click **Generate token** → choose your app → **Token expiration: Never** → tick:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
   → Generate. **Copy it now** (it is shown once).
4. Paste it into `.env.local` as `WHATSAPP_ACCESS_TOKEN=...` (and in Vercel → Settings → Environment Variables if deployed, then Redeploy).
5. Restart `pnpm dev`.
6. **Check:** send "Hi" from a test phone; you should get the voice reply. Never put the token in GitHub.

If the app is not linked to the WhatsApp account any more (messages don't arrive), run once:
```powershell
cd "D:\Vibe coing apps\discharge-saathi"
$t = ((Get-Content .env.local | Select-String '^WHATSAPP_ACCESS_TOKEN=') -replace '^WHATSAPP_ACCESS_TOKEN=','')
Invoke-RestMethod -Method Post -Uri "https://graph.facebook.com/v21.0/3753033894869688/subscribed_apps" -Headers @{ Authorization = "Bearer $t" }
```

---

## 3. Demo logins for judges (DONE)

- Two demo accounts were added to the existing hospital (Sunrise Mother & Child Hospital), so judges see the existing patients:
  - Doctor + admin: `demo.doctor@example.com`
  - Nurse: `demo.nurse@example.com`
  - Passwords: in `.env.local` (`NEXT_PUBLIC_DEMO_*`) and in the README table "Demo logins for judges".
- **Docker / demo mode:** two buttons, "Continue as demo doctor (admin)" and "Continue as demo nurse". No password.
- **Live site:** the sign-in form is prefilled with the demo doctor; the nurse login is in the README. This needs the four `NEXT_PUBLIC_DEMO_*` variables in Vercel (copy them from `.env.local`).
- After judging: delete both users in Supabase → Authentication → Users.

---

## 4. Deploy to Vercel and put the link on GitHub

1. **vercel.com** → Continue with GitHub → **Add New → Project** → Import `maheepatel/discharge-saathi` (branch `main`).
2. **Environment Variables** (before Deploy): open `.env.local`, copy ALL of it, paste into the first "Key" box (Vercel splits it). Then change:
   - `DEMO_MODE` = `false`
   - `NEXT_PUBLIC_SITE_URL` = `https://<project>.vercel.app`
   - Keep the `NEXT_PUBLIC_DEMO_*` four (prefilled judge logins), `CRON_SECRET`, `DEMO_SESSION_SECRET`.
   - `WHATSAPP_ACCESS_TOKEN` = the **never-expiring System User token** from step 2.
3. **Deploy** (about 2 min). If the real address differs, fix `NEXT_PUBLIC_SITE_URL`, then Deployments → ⋯ → **Redeploy**.
4. **Supabase** → Authentication → URL Configuration: Site URL = Vercel address; Redirect URLs → add `https://<project>.vercel.app/auth/callback`.
5. **Meta** → WhatsApp → Configuration → Webhook → Edit: Callback URL `https://<project>.vercel.app/api/whatsapp/webhook`, same verify token → Verify and save. ngrok is no longer needed.
6. **Check:** open `https://<project>.vercel.app/api/health` → `{"ok":true}`; open `/login` → form already filled → Sign in → dashboard.
7. **Put the link on GitHub:**
   - Repo page → ⚙️ next to **About** → Website: paste the Vercel link → Save.
   - README: replace the line `🌐 **Live demo:** (add link)` near the top with the link, then push (section below).

## Push to GitHub
```powershell
cd "D:\Vibe coing apps\discharge-saathi"
git status          # make sure no .env.local or keys are listed
git add -A
git commit -m "your message"
git push origin part-a
git push origin part-a:main
```
