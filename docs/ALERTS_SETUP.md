# Emergency SMS and phone calls: setup and test

What happens on a red answer (code decides, never the AI):

| When | Who | How |
|---|---|---|
| At once | Ward phone + staff marked "gets alerts" | SMS: first name, day, reason |
| At once | Family (patient + linked phones) | WhatsApp + SMS in their language: nurse will call; call 108 if breathing trouble, fainting or heavy bleeding |
| 10 min, nobody pressed Mark called | Ward phone + nurses/admins marked "gets alerts" | **Phone call** that reads the alert twice; **press 1** = "I'll call the family" (stops more calls) |
| 20 min, still nobody | Doctors marked "gets alerts" (nurses again if no doctor) | **Phone call** |
| 2 h | Same as the first SMS | SMS "Red flag not called for 2 h" |

The minutes are `ALERT_CALL_NURSE_AFTER_MIN` and `ALERT_CALL_DOCTOR_AFTER_MIN`. Demo mode uses 1 and 2 minutes.

---

## Free SMS: your own Android phone (recommended, no payment)

The app sends SMS through **SMS Gateway for Android**, a free open-source app (Apache-2.0, docs.sms-gate.app). It uses an Android phone with an Indian SIM. The SMS goes out from that SIM, so the SIM plan's free daily SMS is the only cost. Use a spare phone or your own.

1. On the Android phone (Android 5+), open **github.com/capcom6/android-sms-gateway/releases** and download the latest `.apk` from the official repo only. Install it, allowing "install unknown apps" for your browser. If Play Protect warns you, read the warning before going on.
2. Open the app. Allow SMS permission. Turn on **Cloud Server**, then tap **Start Service**. On the dialog, keep **Sign Up** and confirm.
3. Once it says connected, the **Cloud Server** section shows a **username** and **password**. Put them in `.env.local` and in Vercel (Settings → Environment Variables), then redeploy:
   ```
   SMSGATE_USERNAME=...
   SMSGATE_PASSWORD=...
   ```
4. Keep the phone on, with mobile data or Wi-Fi, and with battery optimisation off for the app (Android Settings → Apps → SMS Gateway → Battery → Unrestricted).
5. `/status` shows "SMS fallback: Android phone gateway (free)".

When these are set, the gateway is used instead of Twilio. Messages carry only a first name and the ward number, never the diagnosis, because they pass through the gateway's cloud. For production, the same app can point to a private server the hospital runs.

## 1. Twilio account (10 minutes)

1. Sign up at **twilio.com/try-twilio**. Verify your email and your own phone. The trial comes with free credit.
2. **Trial vs paid (Twilio docs, Dec 2026):** a free trial no longer gives a number of your own. You get shared Twilio-owned numbers inside the **Try it out** pages (Console home → Try it out → Communications → Send an SMS; Voice → Overview → Try out Voice), with 100 SMS and 75 voice minutes, **only to up to 5 verified phones, only in your sign-up country, and with custom message bodies locked**. The app sends its own alert text, so real alerts need an **upgraded** account (add at least $20 under Billing → Upgrade). After upgrading, Phone Numbers → Buy a number gives your own number: that is `TWILIO_FROM_NUMBER`. Sources: twilio.com/docs/usage/trials, /docs/usage/trials/try-out-sms.
3. **Verify every phone you will test with:** Console → Phone Numbers → Manage → **Verified Caller IDs** → Add. Add your phone, the nurse's, the doctor's and the family test phone. **A trial can only call or text verified numbers.**
   The patient's, nurse's and doctor's numbers go here, as the **"To"** side. The "From" is always the Twilio number. For WhatsApp, the same phones must also be on Meta's test list: developers.facebook.com → your app → WhatsApp → API Setup → "To" → **Manage phone number list**.
4. **Allow India:**
   - Voice: Console → Voice → Settings → **Geo permissions** → tick **India**.
   - SMS: Console → Messaging → Settings → **Geo permissions** → tick **India**.
5. Copy the **Account SID** and **Auth Token** from the Console home page.

Trial limits:
- Calls start with a short "trial account" message. Press any key to continue.
- SMS to Indian numbers from a US number is best-effort: it can come from a random sender or be filtered (TRAI DLT rules). Calls are reliable. Real SMS in India needs DLT registration (Twilio with a registered entity, or MSG91).

## 2. Keys (Vercel and `.env.local`)

Vercel → Project → Settings → Environment Variables. Add the same lines to `.env.local` to test locally:

```
TWILIO_ACCOUNT_SID=        # from step 1.5
TWILIO_AUTH_TOKEN=         # from step 1.5
TWILIO_FROM_NUMBER=        # the US number, +1XXXXXXXXXX
APP_URL=https://discharge-saathi-iota.vercel.app   # so "press 1" can reach the app
# Optional, for a quick test (then remove):
ALERT_CALL_NURSE_AFTER_MIN=1
ALERT_CALL_DOCTOR_AFTER_MIN=2
```

Redeploy after saving (Vercel → Deployments → Redeploy). Never commit these values.

## 3. Database (once)

Supabase → SQL Editor → New query → paste **`supabase/upgrade.sql`** → Run. Safe to run again. It adds migration 0013 (call stage and "pressed 1" columns). Without it, everything else works and calls stay off.

## 4. Who gets alerts

- **Ward phone:** `/settings` → Ward phone → `+91XXXXXXXXXX` → Save.
- **Nurse and doctor phones:** a new staff member:

  ```
  node --env-file=.env.local scripts/admin.mjs staff --hospital <hospital-id> --email nurse@hospital.in --name "Sister Priya" --role nurse --phone +91XXXXXXXXXX --alerts
  ```

  An existing one (Supabase → SQL Editor):

  ```sql
  update public.staff set phone_e164 = '+91XXXXXXXXXX', receives_escalations = true where display_name = 'Dr Demo';
  ```

  Role `doctor` gets the 20-minute call. `nurse` and `admin` get the 10-minute call.

## 5. Every-5-minute check (calls need it)

Vercel Hobby runs crons only once a day, so use **cron-job.org** (free):
1. Create a cronjob. URL: `https://discharge-saathi-iota.vercel.app/api/cron/escalate`. Schedule: every 5 minutes.
2. Advanced → Headers → `Authorization: Bearer <your CRON_SECRET>`.
3. Save, then "Test run". It should answer `{"ok":true,...}`.

An open dashboard also runs the check every 30 seconds, and so does every WhatsApp message.

## 6. Test it (live)

1. Make a test discharge with **your phone as the family number**. Approve it, and join on WhatsApp with the QR or START code.
2. On the patient → **Follow-up plan** tab, press **Send day 1**.
3. Reply on WhatsApp: *"saans nahi aa rahi"* (or *"chest pain"*).
4. Expect:
   - the ward phone and staff marked "gets alerts" get an SMS;
   - your phone gets the 🔴 WhatsApp message plus an SMS.
5. Do not press Mark called. After 1 minute (with the test settings), the **nurse phone rings**. Press **1**: the dashboard card shows "Answered alert call".
6. To test the doctor: make another red reply, ignore the first call, and the **doctor phone rings** after 2 minutes.
7. Set the minutes back to 10 and 20 (or delete the two lines).

**Local demo test** (no Supabase): put `DEMO_ALERT_PHONE=+91XXXXXXXXXX` (a verified phone) and the Twilio keys in `.env.local`. Restart, then on the dashboard use Demo tools → "emergency". The SMS and call arrive. "Press 1" only works on the deployed app, because Twilio can't reach localhost.

## If something doesn't arrive

`/status` shows whether Twilio is configured. Vercel → Logs, search for:

| Log event | Meaning |
|---|---|
| `call_not_configured` / `sms_not_configured` | Keys missing |
| `call_failed status 400` / `21219` | Number not verified (trial) or India not allowed in Geo permissions |
| `alert_call_query_failed` | `upgrade.sql` not run yet |
| `alert_call_stage calls:0` | No phones saved for that hospital |
