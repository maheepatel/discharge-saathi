# Round 2 submission: Discharge-Saathi

Deadline: **30 Nov 2026, 11:59 PM**. Aim to submit by early evening, since uploads take longer than expected.

## Checklist

| # | Item | Status | Who |
|---|---|---|---|
| 1 | **Public repo** with Docker Compose; `docker compose up` starts the app; env vars and keys listed in README | Dockerfile + `docker-compose.yml` + README ready on `part-a` | Make the repo public; merge `part-a` → `main` |
| 2 | **Video walkthrough**, public YouTube link | Script below | You record and upload (set to **Public** or **Unlisted** per the rules: they say public) |
| 3 | **Idea deck**: problem, solution, market, dependencies with risks, rollout + GTM | `deck/Discharge-Saathi-deck.pdf` (10 slides) + `deck/index.html` | Upload the PDF |
| 4 | Deployed link (optional) | Not yet | Skip unless there's time |

### Before making the repo public
- [x] Secrets audit: no `.env` file or key in any commit on any branch (checked; the pre-commit hook guards new ones)
- [ ] Merge `part-a` into `main` so the default branch is the full app
- [ ] GitHub → **Settings → General → Danger zone → Change visibility → Public**
- [ ] Close the Dependabot PRs without merging (they'd add `dependabot[bot]` as a contributor)
- [ ] Test on your machine: open Docker Desktop, then `docker compose up --build` → http://localhost:3000

## Video script (about 3 minutes)

Record the screen at 1080p, with **Demo mode** so no real data shows. Use the demo nurse and made-up patients only.

| Time | Show | Say (short) |
|---|---|---|
| 0:00–0:15 | Deck slide 2 (61% on days 8–42) | "Most infection deaths after birth happen after the mother goes home." |
| 0:15–0:25 | Home page → **Open the ward demo** | "Discharge-Saathi: the doctor speaks once." |
| 0:25–0:35 | Login → **Continue as demo nurse** | "Every staff member signs in first; everything else is locked." |
| 0:35–1:10 | **New discharge**: hold the Wispr Flow key and dictate the whole summary into the box (name, WhatsApp, Kannada, plan). The **Heard** chips fill live. **Ctrl+Enter.** | "One dictation with Wispr Flow. Name, number, language and medicines are read from my words. No typing, no clicking." |
| 1:10–1:35 | Review page: ℞ table with 1-0-1 codes, warning signs, original text | "AI fills a strict form; code checks it; the nurse checks it next to the original." |
| 1:35–1:50 | Upload tab → a photo of a printed summary | "Or a phone photo. Sarvam Vision reads Indian documents." |
| 1:50–2:05 | An approved patient → **Print discharge card** | "The family gets a card with a WhatsApp QR. No name on it, in case it's lost." |
| 2:05–2:35 | Dashboard → Demo tools → **Fever + wound discharge** → red card appears → **Mark called** | "Signed rules, not the AI, decide red. Red comes first; if no one calls in 2 hours, it escalates." |
| 2:35–2:50 | `docker compose up` in a terminal, then the browser | "One command runs it." |
| 2:50–3:00 | Deck slide 10 (the ask) | "One ward, 100 mothers, 30 days." |

Tips: zoom the browser to 110–125% so text reads on YouTube. Do one silent run-through first. Keep the notes from `deck/index.html` (press **N**) open on a second screen.

## Where everything lives

| Thing | Path |
|---|---|
| Deck (PDF to upload) | `deck/Discharge-Saathi-deck.pdf` |
| Deck (presentable, press N for notes) | `deck/index.html` |
| Deck source | `deck/slides.html` (rebuild: see `deck/README.md`) |
| Run instructions + env vars | `README.md` |
| Docker | `Dockerfile`, `docker-compose.yml`, `.dockerignore` |
