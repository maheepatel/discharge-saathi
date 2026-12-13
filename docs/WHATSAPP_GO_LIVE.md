# WhatsApp: add a demo phone today, then open it to everyone

Two separate jobs:

- **A. Today, 5 minutes:** add one more phone (your demo "patient" phone) to Meta's test number. Only phones on this list (5 at most) get replies.
- **B. For judges and every family:** move from the test number to a real business number and switch the app to Live. Then anyone who scans the QR and sends `START <code>` gets the full flow.

Sources: Meta's [Cloud API get started](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started), [business phone numbers](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers/), [register a number](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/registration/), [webhooks overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview/), [display names](https://developers.facebook.com/documentation/business-messaging/whatsapp/display-names). Seen 12 Dec 2026. Meta renames dashboard buttons often; if a label differs, look for the nearest match.

---

## A. Add one more phone to the test number (works today)

1. On a computer, open **developers.facebook.com → My Apps →** your Discharge-Saathi app.
2. Left menu: **WhatsApp → API Setup**.
3. Under **Send and receive messages**, find the **To** field. Open its dropdown and choose **Manage phone number list**.
4. Click **Add phone number**. Enter the demo phone's number with country code (for India: `+91` and the 10 digits).
5. That phone gets a **confirmation code in WhatsApp**. Type it into the dialog. The number is now verified and shows in the **To** list.
6. Up to **5** phones can be on the list. Remove an old one first if the list is full.
7. Test: on the demo phone, scan a printed report's QR. WhatsApp opens with `START <code>` typed; press send. You should get the hello, the voice note, the medicine list and the help text.
8. Each printed QR code works once. For a second test, print the report again (a new print makes a new code).

If the demo phone gets nothing:
- Check it is on the list (step 3) and that you sent to **+1 555 182 6105** (the test number).
- Open `/status` on the live site: the WhatsApp token, number and webhook must be green.
- Vercel → project → **Logs**: look for `metaCode 131030` ("recipient not in allowed list").

---

## B. Open it to every phone (judges, families)

The test number can never reply to phones outside its list. You need a real number registered to the Cloud API, and the app in Live mode.

### B1. Get a number
1. Use a SIM that is **not** on WhatsApp or WhatsApp Business. If it is, delete the WhatsApp account on that phone first (WhatsApp → Settings → Account → Delete account). After registration the number works **only** through the API, not in the WhatsApp app.
2. Keep the SIM in a phone that can receive an SMS or a call for the code.

### B2. Add it to your WhatsApp Business Account
1. **business.facebook.com → Settings (Business settings) → Accounts → WhatsApp accounts →** your account → **WhatsApp Manager → Phone numbers → Add phone number**.
2. Display name: the hospital or product name (for example "Discharge Saathi"). It must match your business; Meta can reject unrelated names. Pick a category (Medical and health).
3. Verify by **SMS or voice call** code.
4. Copy the new number's **Phone number ID** (WhatsApp Manager → Phone numbers, or App Dashboard → WhatsApp → API Setup → From dropdown).

### B3. Register the number for the Cloud API
This is API-only. Pick any 6-digit PIN and keep it safe: it becomes the number's two-step verification PIN. Run this in PowerShell, with your permanent System User token and the new Phone number ID:

```powershell
$token = Read-Host "Paste the System User token"; $id = Read-Host "Paste the new Phone number ID"; Invoke-RestMethod -Method Post -Uri "https://graph.facebook.com/v21.0/$id/register" -Headers @{ Authorization = "Bearer $token" } -ContentType "application/json" -Body '{"messaging_product":"whatsapp","pin":"123456"}'
```

Replace `123456` with your PIN. Success prints `success : True`. If the number already had two-step verification, use that existing PIN.

### B4. Payment method
WhatsApp Manager → **Settings → Payment methods → Add**. Replies to families who wrote first are free inside 24 hours. Reminder templates (business-started) are charged per message.

### B5. Switch the app to Live
1. App Dashboard → top bar **App Mode: Development → Live**.
2. Meta asks for a **privacy policy URL**: use `https://discharge-saathi-iota.vercel.app/privacy`. Add a **terms URL** too if asked (`/terms`), an app icon and a category.
3. Why it matters: in Development mode Meta does not send webhooks for real (production) numbers, so the bot never hears the family.
4. Business verification (Business settings → Security center → Start verification) raises limits and gets the display name approved. It is not needed for families who message first, but start it now; it can take days.

### B6. Point the app at the new number
1. **Vercel → project → Settings → Environment Variables:** set `WHATSAPP_PHONE_NUMBER_ID` to the new ID. Keep `WHATSAPP_ACCESS_TOKEN` (the System User token) as it is, as long as that System User has access to this WhatsApp account (Business settings → Users → System users → Assigned assets).
2. **Redeploy** (Vercel → Deployments → ⋯ → Redeploy). Environment changes apply only to new deployments.
3. **Supabase → Table editor → hospitals →** set `whatsapp_display_e164` to the new number (for example `+9198xxxxxxxx`). The QR on every report uses this number.
4. The webhook URL stays `https://discharge-saathi-iota.vercel.app/api/whatsapp/webhook`. It is set on the app, so it covers the new number automatically. If you created a **new** WhatsApp Business Account, also subscribe the app to it once:

```powershell
$token = Read-Host "Paste the System User token"; $waba = Read-Host "Paste the WhatsApp Business Account ID"; Invoke-RestMethod -Method Post -Uri "https://graph.facebook.com/v21.0/$waba/subscribed_apps" -Headers @{ Authorization = "Bearer $token" }
```

### B7. Test with a phone that was never on the list
1. Print a new report (new QR).
2. From any phone, scan the QR and send `START <code>`. Expect the hello, the voice note, the medicine list and the help text.
3. Send a voice note "paracetamol kab leni hai" (medicine answer), then "doctor se milna hai kal subah" (slot list), then "masoodon se khoon aa raha hai" (red alert on the dashboard and an SMS to the ward phone).
4. `/status` should be all green.

### Limits to know
- Families and judges message **first** (`START`), so replies are not capped. Business-started messages (the reminders) are limited for unverified businesses (Meta's starting tier is 250 people a day).
- Free-form replies work only within 24 hours of the family's last message. Reminders after that need the approved `medicine_reminder` template (`docs/TWILIO_SETUP.md` §2, then set `WHATSAPP_REMINDER_TEMPLATE`).
- Until the display name is approved, the chat may show only the phone number.
