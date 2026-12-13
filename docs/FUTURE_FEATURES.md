# Future features: built or designed, blocked by cost or accounts

For the next developer. Each item solves a real problem or edge case we hit. What blocks it is a paid plan, an account approval, or a registration, not missing code (unless it says so). Status as of 13 Dec 2026.

| # | Feature | Problem it solves | Status | Blocker | Rough cost | Where the code is |
|---|---|---|---|---|---|---|
| 1 | **Real WhatsApp business number** | Only 5 verified phones can use the bot today, so judges and real families can't scan and use it | Code ready | A spare SIM not on WhatsApp, Meta app in Live mode, display name approval; Meta may ask for a payment method | Replies to families who write first are free; reminder templates are charged per message | `docs/WHATSAPP_GO_LIVE.md` part B |
| 2 | **SMS alerts to ward, doctor and family** | Red alerts when WhatsApp fails or the phone has no data | Code ready, tested with logs only | Twilio's free trial locks custom message text; Indian SMS at scale needs TRAI DLT registration (sender ID and templates) | Twilio about $20 to start; Indian DLT providers (MSG91 etc.) charge per SMS plus a DLT fee | `lib/channels/sms.ts`, `docs/ALERTS_SETUP.md` |
| 3 | **Emergency phone-call ladder** | A red flag nobody acts on: ring the nurse at 10 min, the doctor at 20 min; press 1 to acknowledge | Code ready, stages tested locally | Twilio Voice needs a paid account and a bought number | Twilio per-minute rates plus about $1–2/month for the number | `lib/channels/voice-call.ts`, `lib/flags/call-ladder.ts`, `app/api/voice/ack` |
| 4 | **Reminders after the 24-hour window** | WhatsApp allows free-form messages only within 24 h of the family's last message; later reminders need a template | Code ready | An approved `medicine_reminder` utility template on a live number | Charged per template message | `WHATSAPP_REMINDER_TEMPLATE`, `docs/TWILIO_SETUP.md` §2 |
| 5 | **Voice phone call for families without smartphones** | Feature-phone and elderly patients can't use WhatsApp | Researched, not built | An Indian IVR or voice provider (Exotel, Plivo) plus Sarvam speech; TRAI rules on automated calls | Paid per minute | Research in `discharge-saathi-research/REPORT.md` |
| 6 | **Business verification and display name** | The chat shows only a phone number until Meta approves the name; higher message limits | Not started | Meta business verification (documents, can take days) | Free | Meta Business settings → Security center |
| 7 | **Android phone SMS gateway** | Free SMS from the hospital's own SIM | Code ready (`SMSGATE_*`) | Dropped for now: needs an app installed on a hospital phone that stays online | Free (SIM plan) | `lib/channels/sms.ts` |
| 8 | **Frequent background jobs** | Escalation checks every 5 min without a dashboard open | Works with the free cron-job.org | Vercel Hobby runs built-in crons only once a day | Free with cron-job.org; Vercel Pro otherwise | `/api/cron/escalate`, `docs/ALERTS_SETUP.md` |

## Not paid, just not built yet

| Feature | Why | Effort |
|---|---|---|
| **Judge demo QR** | Each printed QR works once. A reusable demo QR would give every scanner their own copy of a demo patient. Needs item 1 for phones off the test list. | About 30 min |
| **Real voice-note language check** | Language following is tested with typed text and simulated webhooks. Sarvam auto-detect on a real spoken voice note is untested. | Test only |
| **ABDM / ABHA and hospital HMIS links** | Pull the discharge summary from the hospital system instead of dictation. Needs ABDM sandbox registration and HMIS access per hospital. | Days, per integration |
| **Nurse reply as voice** | Nurses type replies to family questions; a dictated reply would be faster. | Small: reuse the dictation mic |

## Rules any future work must keep
- Code makes the safety decisions; the AI never does. Nothing reaches a family before a nurse approves.
- No keys in git. No patient details in logs. SMS carries only a first name and the ward number.
