# Setup: accounts and keys

Everything Discharge-Saathi needs before we write code. Every service below has a free tier or free credit, except Anthropic, which needs a small prepaid balance.

Never paste a key into chat, a commit, an issue or a screenshot. Keys go only into `.env.local` on your own machine and into Vercel's environment settings. `.env.local` is git-ignored.

## What we need

| # | Service | What it does for us | Keys it gives us | Cost | Who gets it |
|---|---|---|---|---|---|
| 1 | GitHub | Private repo, pull requests, CI | none (repo access) | Free | Lead creates, invites teammate |
| 2 | Wispr Flow | Doctor dictation, and how we build by voice (required by the rules) | none | Free tier works | Both |
| 3 | Anthropic | Turns dictation and documents into the plan; reads PDFs and photos; simplifies the plan | `ANTHROPIC_API_KEY` | Prepaid credits, about $5 is enough for the hackathon | Lead |
| 4 | Sarvam AI | Speech-to-text (Saaras) and text-to-speech (Bulbul) in Hindi and Tamil | `SARVAM_API_KEY` | ₹100 free credit on signup | Lead |
| 5 | Supabase | Database, file storage for audio and photos, staff login | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Free tier | Lead, invites teammate |
| 6 | Meta WhatsApp Cloud API | Real WhatsApp voice notes and photos (optional; the web chat works without it) | `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` | Free test number | Teammate |
| 7 | Vercel | Hosting the live demo | none in the app | Free Hobby plan | Lead |
| 8 | Cloudflare Tunnel | Gives your laptop a public URL so WhatsApp can reach it while developing | none | Free, no account needed | Whoever does WhatsApp |

Tools on each laptop: Node.js 20 or newer, pnpm, Git, VS Code (or any editor), and Wispr Flow.

We do **not** need a Gemini key (Claude reads PDFs and photos), a telephony account (no phone calls in the MVP), or the Wispr Flow API (it needs approval; the Flow app covers dictation).

## Step by step

### 1. GitHub (lead)

1. Go to github.com, click **New repository**.
2. Name it `discharge-saathi`, choose **Private**, tick **Add a README**, choose the **Node** `.gitignore`. No licence for a private repo.
3. **Settings → Collaborators → Add people** → your teammate's GitHub username. They accept the email invite.
4. **Settings → Branches → Add branch ruleset** for `main`: require a pull request, 1 approval, and passing status checks; block force pushes.
5. On both laptops, set your own identity once, so commits show you, not anyone else:
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "the-email-on-your-github-account"
   ```
   GitHub lists contributors from commit authors. Commits are authored by you two only, with no co-author lines, so only you two appear.

### 2. Wispr Flow (both)

1. Go to wisprflow.ai and download Flow for your laptop (Windows or Mac) and phone (Android or iPhone).
2. Sign in with the **same email you registered for the hackathon**.
3. In Flow settings, add languages: English, Hindi, Hinglish and Tamil.
4. In the **Dictionary**, add the words Flow will mishear: Discharge-Saathi, cefuroxime, paracetamol, ondansetron, Ayushman, 14555.
5. Optional: email enterprise@wisprflow.ai asking for API access. Nothing depends on it.

### 3. Anthropic (lead)

1. Go to console.anthropic.com and sign up.
2. **Billing → Add credits**: $5 is enough for the hackathon.
3. **Settings → Limits**: set a monthly spend limit (for example $20) so a bug can't run up a bill.
4. **API keys → Create key**, name it `discharge-saathi-dev`. Copy it once into `.env.local` as `ANTHROPIC_API_KEY`.
5. Share it with your teammate in person or by a password manager, never in chat. Better: each of you creates your own key in the same workspace.

### 4. Sarvam AI (lead)

1. Go to dashboard.sarvam.ai and sign up. You get ₹100 of free credit.
2. **API keys → Create new key**. Copy it into `.env.local` as `SARVAM_API_KEY`.
3. Check the rate limit on the dashboard (pay-as-you-go allows about 60 requests a minute, which is plenty).

### 5. Supabase (lead)

1. Go to supabase.com, sign in with GitHub, click **New project**.
2. Name `discharge-saathi`, set a strong database password (save it in a password manager), region **Mumbai (ap-south-1)** so data stays in India.
3. **Project Settings → API keys**: copy the **Project URL**, the **publishable** key and the **secret** key into `.env.local`.
4. The secret key bypasses all access rules. It is used only in server code, never in the browser.
5. **Organization → Team → Invite** your teammate.
6. We create the tables, storage buckets and access rules from migration files in the repo, not by clicking in the dashboard.

### 6. Meta WhatsApp Cloud API (teammate, optional)

Give this a 2-hour limit. If it isn't working by then, we demo with the web chat screen.

1. Go to developers.facebook.com, log in with a Facebook account, and register as a developer.
2. **My Apps → Create app**, pick the use case **Connect with customers through WhatsApp**, and create or pick a business portfolio.
3. In the app, open **WhatsApp → API Setup**. Meta gives you a **test phone number** and a **temporary access token** (it expires in 24 hours).
4. Copy the **Phone number ID** and the token into `.env.local`.
5. Under **To**, add up to 5 recipient numbers (both of your phones, plus a judge's on demo day) and verify each with the code WhatsApp sends.
6. **App settings → Basic**: copy the **App secret** into `.env.local`. We use it to check that incoming webhooks really come from Meta.
7. Make up a long random string for `WHATSAPP_VERIFY_TOKEN`.
8. For a token that doesn't expire: **Business settings → Users → System users → Add**, give it the app, then **Generate token** with `whatsapp_business_messaging` and `whatsapp_business_management`.
9. Webhook: once the app runs, **WhatsApp → Configuration → Webhook**. Set the callback URL to `https://<your-tunnel-or-vercel-url>/api/whatsapp/webhook`, enter the verify token, then subscribe to the **messages** field.

### 7. Vercel (lead)

1. Go to vercel.com, sign in with GitHub, **Add New → Project**, import `discharge-saathi`.
2. **Settings → Environment Variables**: add every key from `.env.example`.
3. **Settings → Functions → Region**: Mumbai (bom1).
4. Every pull request gets its own preview link automatically.

### 8. Cloudflare Tunnel (for WhatsApp while developing)

1. Install `cloudflared` (on Windows: `winget install Cloudflare.cloudflared`).
2. With the app running on port 3000: `cloudflared tunnel --url http://localhost:3000`.
3. Use the `https://….trycloudflare.com` address it prints as the webhook base URL. It changes every run, so update it in Meta when it does.

## `.env.example` (committed, with no real values)

```bash
# AI
ANTHROPIC_API_KEY=
SARVAM_API_KEY=

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=

# WhatsApp (optional; leave empty to use the web chat)
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_APP_SECRET=
WHATSAPP_VERIFY_TOKEN=

# Runs on seeded patients and recorded replies, with no API calls
DEMO_MODE=true
```

## Checklist before development starts

- [ ] Private repo created, teammate added, `main` protected
- [ ] `git config` set to your own name and email on both laptops
- [ ] Wispr Flow installed and signed in on both laptops
- [ ] Anthropic key with a spend limit
- [ ] Sarvam key
- [ ] Supabase project in Mumbai, teammate invited
- [ ] Vercel linked to the repo
- [ ] WhatsApp test number working, or the decision to use the web chat
- [ ] Round 2 problem statement read, and the scope confirmed
