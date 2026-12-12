# Twilio SMS and WhatsApp reminder template setup

All facts below were checked on **12 Dec 2026** against the source linked next to them.
Prices and rules change. Recheck the linked page before you pay or launch.
Where a page could not be read, this guide says so. Nothing here is a guess.

---

## 0. What the code expects (read this first)

Checked in `lib/channels/sms.ts` and `lib/config/env.ts`.

| Env var | Used for |
|---|---|
| `TWILIO_ACCOUNT_SID` | Account ID. Goes in the API URL and in Basic auth. |
| `TWILIO_AUTH_TOKEN` | Password for Basic auth. |
| `TWILIO_FROM_NUMBER` | Sent as the `From` field on every SMS. |

Important facts from the code:

* The sender variable is **`TWILIO_FROM_NUMBER`**, not `TWILIO_FROM`. A variable named `TWILIO_FROM` is ignored.
* All three must be set. If any one is missing, the app logs `sms_not_configured` and sends nothing.
* If `MESSAGING_PAUSED=true`, no SMS is sent at all.
* The app calls `POST https://api.twilio.com/2010-04-01/Accounts/<SID>/Messages.json` with `To`, `From` and `Body`.
* The body is cut to 600 characters before sending.
* The app does not set a `StatusCallback`. Delivery status is only visible in the Twilio Console or by fetching the message (see section 1.10).
* For India, `TWILIO_FROM_NUMBER` will hold your **DLT registered alphanumeric sender ID** (for example `DSAATH`), not a phone number. The Twilio `From` field accepts it as plain text, so no code change is needed.
* `WHATSAPP_REMINDER_TEMPLATE` and `WHATSAPP_REMINDER_TEMPLATE_LANG` are **not read by the code yet**. They are planned. Section 2 describes what they should hold.

> **Biggest risk found:** in India, every SMS must match a DLT approved content template. The app builds some SMS text freely (for example the red alert in `lib/agent/whatsapp-agent.ts` sends `speakable(text)`). Free text that does not match a registered template is likely to be blocked. Before launch, every SMS the app sends must come from a fixed template with only the variable parts changing.

---

## 1. Twilio SMS

### 1.1 Create an account

1. Go to twilio.com and sign up with your email and your own mobile number.
2. Verify your email and phone when asked.
3. Your sign up phone number decides your trial country. Use an Indian number if you want to test in India.

### 1.2 Trial limits

Source: https://www.twilio.com/docs/usage/trials (seen 12 Dec 2026)

* "Each account can verify up to **5 recipients**." Your sign up number is verified automatically.
* You can text only verified numbers.
* SMS and voice "are restricted to your sign-up country," set by the number you registered with.
* India is in the list of trial countries.
* The trial gives free units instead of a dollar balance. SMS: 100 units.
* SMS: "Custom message bodies are not supported." You must use Twilio provided templates or message examples.
* "Trial numbers are shared Twilio-owned numbers." You cannot keep the trial number after upgrade.

What this means for us: **the trial cannot send the app's real reminder or alert text.** Use the trial only to check that your SID and token work. Real testing needs an upgraded account.

An older Twilio support article also says "Alphanumeric Sender IDs cannot be used with trial projects" and that trial SMS start with "Sent from a Twilio Trial account". The current trials page does not mention either point. Source: https://support.twilio.com/hc/en-us/articles/360036052753 (seen via search result 12 Dec 2026; the article itself was not opened).

### 1.3 Upgrade

Source: https://www.twilio.com/docs/usage/trials (seen 12 Dec 2026)

1. In the Console, click the **Trial** banner at top left, or the **Upgrade your account** button, or search the Console for "Upgrade".
2. Click **Upgrade** and add billing details.
3. Upgrade removes the verified numbers limit.

Note: error 21608 is described as "Upgrade and create an approved primary compliance profile to reach unverified numbers". So after upgrading, finish any compliance profile the Console asks for. Source: https://www.twilio.com/docs/api/errors (seen 12 Dec 2026)

### 1.4 Find the Account SID and Auth Token

* Open the Twilio Console home page. The **Account Info** panel shows the Account SID and the Auth Token (click to reveal).
* I could not open Twilio's help article for this step (https://help.twilio.com/articles/223135267 returned an empty page). Confirm the panel name in your Console.
* Never paste the token into chat, code, git or a screenshot. Put it only in Vercel and in `.env.local`.

### 1.5 Choose a sender for India

Source: https://www.twilio.com/en-us/guidelines/in/sms (seen 12 Dec 2026)

| Sender type | What Twilio says for India | Use it? |
|---|---|---|
| Alphanumeric, domestic, pre-registered | Supported. "Pre-registration required for alpha sender IDs." Provisioning "10 business days." Operators "will append a two-letter prefix" (so `DSAATH` may show as `VM-DSAATH`). | **Yes. This is the only real option.** |
| Alphanumeric, dynamic (not registered) | Operator: not supported. "Any Alphanumeric Sender ID sent to Indian mobile subscribers will be overwritten with a random short number." | No |
| Long code, domestic (Indian number) | "Not Supported." | No |
| Long code, international | Twilio supported, but sender ID not preserved. | Not for production |
| Short code | Twilio: "Not Supported." | No |

The guidelines also say: Twilio "only supports registration for DLT-registered Alphanumeric Sender IDs."

### 1.6 Can Indian numbers reply?

No. The India guidelines list "Two-way SMS supported" as **No**. Source: https://www.twilio.com/en-us/guidelines/in/sms (seen 12 Dec 2026)

The Twilio India pricing page also shows no inbound price for India. Source: https://www.twilio.com/en-us/sms/pricing/in (seen 12 Dec 2026)

So the SMS backup is one way. Families must confirm doses on WhatsApp or by calling. Do not write "reply YES" in an SMS.

### 1.7 India DLT registration

DLT is TRAI's system. Your hospital (or your company) registers once as a Principal Entity on an operator's DLT portal. Then it registers a header (sender ID), content templates and, where needed, consent templates.

**Order of work** (Twilio's rule: "Completion of company and Sender ID registration within the mobile operators' DLT portal is necessary" before you ask Twilio. Source: https://www.twilio.com/en-us/guidelines/in/sms, seen 12 Dec 2026)

1. **Entity registration.** Register the business on one DLT portal. You get a Principal Entity ID.
   * Portals named by Infobip: MTNL, BSNL, Jio, Airtel, VI, STPL and Tata Teleservices. Source: https://www.infobip.com/docs/essentials/asia-registration/dlt-registration (seen 12 Dec 2026)
   * Documents listed by Infobip: PAN card (mandatory), letter of authorization, board resolution or power of attorney for the signatory, and one proof of business such as GST or CIN certificate. Same source.
   * Fee: Infobip says a one time fee of "Rs. 5,900" on the first platform, with other platforms free. Other vendor pages give different figures. This is a vendor page, not an operator page. **Check the fee on the portal itself.**
   * I tried to open Jio's portal (https://trueconnect.jio.com/) and it showed only "Loading...". I could not read any operator portal directly.
2. **Header (sender ID).** Register a short alphabetic header such as `DSAATH`. Infobip describes headers as six characters, alpha for "transactional, service implicit/explicit type of traffic". Pick one that fits the hospital or the app name.
3. **Content templates.** Register every SMS text you will send, in every language, with its variable slots.
   * Twilio: "Generic variables (e.g., {#var#}) are no longer permitted." Each variable must use a standardized tag "such as #numeric#, #url#, #cbn#." Check the portal's tag list for the right tag for a medicine list.
   * "Sending messages with shortened URL is not allowed."
   * Links or numbers that ask the reader to act are delivered "only if the destination is pre-whitelisted on the DLT platform."
   * Sender IDs "must be used strictly according to its DLT approved use-case." Twilio names transactional, service implicit and service explicit as use cases (search result summary of the same page).
   * Source for all four points: https://www.twilio.com/en-us/guidelines/in/sms (seen 12 Dec 2026)
4. **Consent template.** If a template is registered as service explicit, the recipient's consent must be recorded on DLT using a consent template. Keep proof of consent from the discharge desk (the family member agreed to get reminders). Twilio also says: "Get opt-in consent from each end-user before sending any communication to them."
5. **Send it to Twilio.** Twilio's India registration article asks for a spreadsheet of templates, your Principal Entity ID, and a DLT portal screenshot showing Entity ID, DLT template ID, header and communication type, submitted through Twilio's pre-registration form. I could not open the article (https://support.twilio.com/hc/en-us/articles/21162166457755 returned HTTP 403). These details come from a search result summary of it, seen 12 Dec 2026.
6. **Wait.** Twilio provisioning is "10 business days" after a complete request. DLT portal approval time is not given on any official page I could read. Vendor pages say about 3 to 10 business days per step. Plan for **3 to 5 weeks total**.

Suggested templates for this app (adapt to the portal's tag rules):

* Reminder backup (one per language): "Discharge-Saathi: {patient} ki {time} ki dawa ka samay hai: {medicines}. WhatsApp par jawab dein ya {hospital phone} par call karein."
* Red alert to staff: "Discharge-Saathi ALERT: patient {name}, bed {bed}, reported {symptom}. Please check the dashboard."

Then change the app so it only fills these fixed texts.

### 1.8 Unicode, segment length and cost

Source for limits: https://www.twilio.com/docs/glossary/what-sms-character-limit (seen 12 Dec 2026)
Source for price: https://www.twilio.com/en-us/sms/pricing/in (seen 12 Dec 2026, page says prices are current as of November 2026)

* English text uses GSM-7: 160 characters in one segment, 153 per segment when split.
* Hindi, Tamil and Kannada scripts are not in GSM-7, so the whole SMS switches to UCS-2: **70 characters** in one segment, **67** per segment when split.
* One emoji or one Indian script letter turns the whole message into UCS-2.
* "Twilio bills SMS per message segment sent."
* Price to India: **$0.0832 per segment** (same for international numbers and alphanumeric sender IDs).
* Failed message processing fee: $0.001 per message that ends in "Failed".
* The pricing page does not mention DLT fees. Volume discounts need a sales contact.

Worked examples at $0.0832 per segment:

| Message | Segments | Cost |
|---|---|---|
| English, 150 characters | 1 | $0.0832 |
| English, 600 characters (the app's cap) | 4 | $0.3328 |
| Hindi, 70 characters | 1 | $0.0832 |
| Hindi, 200 characters | 3 | $0.2496 |
| Hindi, 600 characters (the app's cap) | 9 | $0.7488 |

Twilio recommends keeping SMS under 320 characters. For Indian scripts, aim for **under 134 characters (2 segments)**. Also note the India guidelines say concatenation "may not be supported" for some sender ID types, so short messages are safer.

### 1.9 Set the env vars in Vercel

Source: https://vercel.com/docs/environment-variables (page last updated 17 Sep 2026, seen 12 Dec 2026)

1. Open the project in Vercel. Go to **Settings, Environment Variables**.
2. Add these three, scoped to Production (and Preview if you test there):
   * `TWILIO_ACCOUNT_SID`
   * `TWILIO_AUTH_TOKEN` (choose **Secret** type; Secret values "are write-only after saving")
   * `TWILIO_FROM_NUMBER` (your DLT sender ID, for example `DSAATH`)
3. Redeploy. "Any change you make to environment variables are not applied to previous deployments, they only apply to new deployments."

CLI option: `vercel env add TWILIO_AUTH_TOKEN production --type secret`

Also open **Console, Messaging, Settings, Geo Permissions** in Twilio and tick **India**, then save. Sending to a disabled country gives error 21408. Source: https://www.twilio.com/docs/messaging/guides/sms-geo-permissions (seen 12 Dec 2026)

### 1.10 Test with curl

Run this in a terminal. Replace the placeholders. Do not save the real token in any file.

```bash
curl -X POST "https://api.twilio.com/2010-04-01/Accounts/ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/Messages.json" \
  --data-urlencode "To=+91XXXXXXXXXX" \
  --data-urlencode "From=DSAATH" \
  --data-urlencode "Body=<exact text of one approved DLT template, with variables filled>" \
  -u "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx:your_auth_token_here"
```

The request shape (`To`, `From`, `Body`, Basic auth) follows https://www.twilio.com/docs/messaging/api/message-resource (seen 12 Dec 2026). That page uses an API key and secret for `-u`; the Account SID and Auth Token also work and match what the app does.

A good reply has `"status": "queued"` and a `"sid"` that starts with `SM`. Copy the SID.

Check the final status:

```bash
curl "https://api.twilio.com/2010-04-01/Accounts/ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx/Messages/SMxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.json" \
  -u "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx:your_auth_token_here"
```

### 1.11 Check delivery logs

* Console: **Monitor, Logs, Messaging**. Each row shows To, From, status and error code. (Twilio's error pages refer to "Messaging logs"; I did not open a page that shows the exact menu path, so confirm it in your Console.)
* Status values include `queued`, `sending`, `sent`, `delivered`, `undelivered` and `failed`. Source: https://www.twilio.com/docs/messaging/api/message-resource (seen 12 Dec 2026)
* `error_code` is set when status is `failed` or `undelivered`. Twilio warns not to rely on `error_code` and `error_message` programmatically, since they may change.
* The app only logs `sms_sent` or `sms_failed` with the HTTP status. `sms_sent` means Twilio accepted the request, **not** that the phone got it. To track delivery inside the app, add a `StatusCallback` URL later.

---

## 2. WhatsApp reminder template (Meta Cloud API)

### 2.1 Why a template is needed

When a user messages the business, a 24 hour customer service window opens and resets with each user message. Source: https://whatsappbusiness.com/products/platform-pricing/ (seen 12 Dec 2026). Reminders at morning, afternoon and night often fall outside that window, so they must use an approved template. Only templates with `APPROVED` status can be sent. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview (seen 12 Dec 2026)

### 2.2 Category: utility

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization (seen 12 Dec 2026)

* Utility must be "non-promotional" and either "specific to or requested by the user" or "essential or critical to the user."
* A medicine reminder for a patient who was enrolled at discharge fits this.
* Mixing in any promotion (offers, "book a checkup with 20% off") makes it marketing. Meta can move a wrongly filed template to marketing, normally with one day notice.

### 2.3 Rules that matter for our text

Sources: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components and https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review (seen 12 Dec 2026)

* Name: lowercase letters, numbers and underscores. The same name can exist in several languages.
* Body: up to 1024 characters, one body per template.
* Quick reply button text: 25 characters maximum. Up to 10 quick reply buttons.
* Footer: 60 characters maximum.
* "The message template cannot start or end with a parameter."
* Parameters must be sequential ({{1}}, {{2}}, {{3}}) and must not contain `#`, `$` or `%`.
* Too many parameters for a short body gets rejected.
* You "must include an example value for each parameter."
* Meta does not translate. Each language is a separate template under the same name, and each counts toward your template limit.

Language codes: Hindi `hi`, English `en`, English US `en_US`, English UK `en_GB`, Tamil `ta`, Kannada `kn`. Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/supported-languages (seen 12 Dec 2026)

### 2.4 Example templates

Template name: `medicine_reminder` (this goes in `WHATSAPP_REMINDER_TEMPLATE`).

Variables (the code sends exactly two, in this order): {{1}} time of day, {{2}} tablets list. See `doseTemplateParams` in `lib/agent/dose-reminders.ts`.

**Hindi (`hi`)**

```
नमस्ते! {{1}} की दवा का समय हो गया है।

दवाइयाँ: {{2}}

दवा लेने के बाद नीचे बटन दबाएँ। धन्यवाद, Discharge-Saathi
```
Sample values: `सुबह`, `Metformin 500 mg 1 गोली, Amlodipine 5 mg 1 गोली`
Buttons (quick reply): `ले ली` and `नहीं ली`

**English (`en`)**

```
Hello! It is time for your {{1}} medicines.

Medicines: {{2}}

Please tap a button below after the dose. Thank you, Discharge-Saathi
```
Sample values: `morning`, `Metformin 500 mg 1 tablet, Amlodipine 5 mg 1 tablet`
Buttons (quick reply): `Taken` and `Not taken`

Both bodies start and end with plain text, as Meta requires. Tamil (`ta`) and Kannada (`kn`) follow the same pattern under the same name.

Create request shape (from Meta's components page; this example is ours, not copied):

```json
{
  "name": "medicine_reminder",
  "language": "en",
  "category": "UTILITY",
  "components": [
    {
      "type": "BODY",
      "text": "Hello! It is time for your {{1}} medicines.\n\nMedicines: {{2}}\n\nPlease tap a button below after the dose. Thank you, Discharge-Saathi",
      "example": { "body_text": [["morning", "Metformin 500 mg 1 tablet, Amlodipine 5 mg 1 tablet"]] }
    },
    {
      "type": "BUTTONS",
      "buttons": [
        { "type": "QUICK_REPLY", "text": "Taken" },
        { "type": "QUICK_REPLY", "text": "Not taken" }
      ]
    }
  ]
}
```

### 2.5 Submit and wait

1. Open WhatsApp Manager, **Message templates, Create template**. Or POST the JSON above to `/<WABA_ID>/message_templates`.
2. Pick **Utility**, enter the name and language, the body, sample values and the two quick reply buttons.
3. Submit. "It can take up to 24 hours for an approval decision to be made."
4. If rejected, edit, add samples and appeal. Appeals are decided "within 24 hours."
5. Limits: 100 templates created per hour per account; 250 templates for an unverified business portfolio.

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review and .../templates/overview (seen 12 Dec 2026)

### 2.6 Sending it (what the code should do)

Set the env vars in Vercel, then redeploy:

* `WHATSAPP_REMINDER_TEMPLATE=medicine_reminder`
* `WHATSAPP_REMINDER_TEMPLATE_LANG=hi` (or `en`, `ta`, `kn`)

Both are already in `lib/config/env.ts`. Without `WHATSAPP_REMINDER_TEMPLATE_LANG` the app picks the template language per patient (Hindi `hi`, English `en`, Tamil `ta`, Kannada `kn`), so create the template in every language you use. Without `WHATSAPP_REMINDER_TEMPLATE` the app sends interactive buttons instead, which only work inside 24 hours of the family's last message.

Send request to `POST https://graph.facebook.com/<API_VERSION>/<PHONE_NUMBER_ID>/messages`. Give each button your own payload so the tap tells you which dose it was. The button block below follows Meta's interactive templates page (https://developers.facebook.com/docs/whatsapp/api/messages/message-templates/interactive-message-templates, seen 12 Dec 2026):

```json
{
  "messaging_product": "whatsapp",
  "to": "91XXXXXXXXXX",
  "type": "template",
  "template": {
    "name": "medicine_reminder",
    "language": { "code": "hi" },
    "components": [
      { "type": "body", "parameters": [
        { "type": "text", "text": "सुबह" },
        { "type": "text", "text": "Metformin 500 mg 1 गोली" }
      ]},
      { "type": "button", "sub_type": "quick_reply", "index": "0",
        "parameters": [{ "type": "payload", "payload": "dose|<doseId>|taken" }] },
      { "type": "button", "sub_type": "quick_reply", "index": "1",
        "parameters": [{ "type": "payload", "payload": "dose|<doseId>|missed" }] }
    ]
  }
}
```

### 2.7 How a button tap arrives at the webhook

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button (seen 12 Dec 2026)

```json
{
  "object": "whatsapp_business_account",
  "entry": [{
    "id": "<WABA_ID>",
    "changes": [{
      "field": "messages",
      "value": {
        "messaging_product": "whatsapp",
        "metadata": { "display_phone_number": "...", "phone_number_id": "..." },
        "contacts": [{ "profile": { "name": "..." }, "wa_id": "...", "user_id": "<BSUID>" }],
        "messages": [{
          "context": { "from": "<business number>", "id": "<id of the reminder message>" },
          "from": "<user phone>",
          "from_user_id": "<BSUID>",
          "id": "<id of this tap>",
          "timestamp": "...",
          "type": "button",
          "button": { "payload": "...", "text": "Taken" }
        }]
      }
    }]
  }]
}
```

How to read it:

* `type` is `"button"` for a tap on a **template** quick reply.
* `button.text` is the label the user saw. In Meta's webhook example, `button.payload` also holds the label. When you set a payload at send time (2.6), the payload you set is what comes back. That second point comes from a search result summary of Meta's docs, so test it once on a real phone.
* `context.id` is the ID of the reminder message that was tapped. Store it when you send, so you can match the tap even without a payload.
* `from` and `wa_id` can be missing when the user has a WhatsApp username and hides the number. Fall back to `from_user_id` or `contacts[].user_id`.
* Match on the payload, never on the label text alone, because the label differs by language.

### 2.8 Price of utility messages in India

Source: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing (seen 12 Dec 2026)

* Utility templates are charged per **delivered** message.
* Utility messages sent inside an open service window became free on 1 July 2025. The developer page says they become charged as `regular` from **1 October 2026**. Meta's marketing page (https://whatsappbusiness.com/products/platform-pricing/, seen 12 Dec 2026) still says "we do not charge ... for utility messages businesses send in response to users." The two Meta pages disagree. Trust the developer page and check your bill.
* Volume tiers lower the utility rate as monthly volume grows. Tiers reset monthly.
* India based customers must move all messaging accounts to INR billing "by December 31, 2026." After that Meta stops delivering non INR messages from 1 January 2027.
* **The India utility rate itself:** I could not read it. The developer page links to INR and USD rate card files but the addresses were not readable, and the interactive table on whatsappbusiness.com did not load its figures for me. A news report (Free Press Journal, via search) says India utility is Rs 0.115 per message. That is **not verified** against Meta. Open the INR rate card from the developer pricing page before budgeting.
* A Business Solution Provider, if you use one, adds its own fee on top.

---

## 3. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Log shows `sms_not_configured` | One of `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` is empty, or you set `TWILIO_FROM` instead | Set all three exact names in Vercel and redeploy |
| No SMS and no log line at all | `MESSAGING_PAUSED=true` | Set it to `false` and redeploy |
| Changed a var in Vercel, nothing changed | Vercel applies env changes only to new deployments | Redeploy |
| `sms_failed` with status 401, Twilio error 20003 "Permission Denied" | Wrong SID or token, or token was rotated | Copy both again from the Console, update Vercel, redeploy |
| Error 21608 | Trial account, or no approved primary compliance profile, sending to an unverified number | Verify the number (trial), or upgrade and finish the compliance profile |
| Trial send of the app's own text fails | Trial allows only Twilio provided message examples, sign up country only | Upgrade before real tests |
| Error 21408 | India not enabled in Geo Permissions | Console, Messaging, Settings, Geo Permissions, tick India, save |
| Error 21211 or 21614 | `To` is not valid E.164 or not a mobile number | Use `+91` plus 10 digits, no spaces |
| Error 21212 or 21606 | `From` is not valid for this account | Use the exact DLT sender ID Twilio confirmed for your account |
| Error 21612 | This To and From combination cannot be sent | Check the sender ID is registered for India with Twilio |
| Status `undelivered`, error 30007 | Filtered by Twilio or the carrier. In India, usually text not matching a DLT template | Send only the exact approved template text. Remove short links and unregistered numbers |
| Status `undelivered`, error 30008 | Unknown carrier error | Retry later. If it repeats, give Twilio support 3 recent Message SIDs under 48 hours old |
| SMS arrives from a random number, not your name | Sender ID not DLT registered or not provisioned at Twilio | Finish DLT and Twilio pre-registration (about 10 business days at Twilio) |
| Sender shows as `VM-DSAATH` | Normal. Operators add a two letter prefix | Nothing to fix |
| Hindi SMS costs far more than English | UCS-2 encoding: 70 or 67 characters per segment | Shorten Indian script texts to 1 or 2 segments |
| Long Hindi SMS arrives in pieces or cut off | Concatenation may not be supported for some sender types | Keep each SMS short |
| Family replies to the SMS and nothing happens | India SMS is one way on Twilio | Ask them to tap the WhatsApp button or call the hospital |
| Error 21610 | Recipient opted out | Do not resend unless they opt back in |
| WhatsApp reminder fails outside 24 hours | Template not approved, or wrong name or language code | Check template status is APPROVED and that name and `language.code` match exactly |
| Template rejected | Body starts or ends with a variable, too many variables, missing samples, or `#`/`$`/`%` in a variable | Add text before {{1}} and after the last variable, add sample values, then appeal |
| Template moved to Marketing | Promotional words in the text | Remove offers and upsell lines, resubmit as a new utility template |
| Button tap not recognised in the webhook | Code only handles session reply buttons, but template taps arrive as `type: "button"` | Handle `type == "button"` and read `button.payload` |
| Button tap has no phone number | User has a WhatsApp username and hides the number | Use `from_user_id` or `context.id` to find the patient |
| WhatsApp messages stop on 1 Jan 2027 | Business portfolio not moved to INR billing | Migrate all messaging accounts to INR before 31 Dec 2026 |

---

## Sources (all seen 12 Dec 2026)

* Twilio India SMS guidelines: https://www.twilio.com/en-us/guidelines/in/sms
* Twilio India SMS pricing: https://www.twilio.com/en-us/sms/pricing/in
* Twilio trial accounts: https://www.twilio.com/docs/usage/trials
* Twilio SMS character limit: https://www.twilio.com/docs/glossary/what-sms-character-limit
* Twilio Message resource: https://www.twilio.com/docs/messaging/api/message-resource
* Twilio Geo Permissions: https://www.twilio.com/docs/messaging/guides/sms-geo-permissions
* Twilio error dictionary: https://www.twilio.com/docs/api/errors
* Twilio India sender ID registration article (could not open, HTTP 403): https://support.twilio.com/hc/en-us/articles/21162166457755
* Infobip DLT guide (vendor page): https://www.infobip.com/docs/essentials/asia-registration/dlt-registration
* Vercel environment variables: https://vercel.com/docs/environment-variables
* Meta template overview: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview
* Meta template components: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/components
* Meta template categorization: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization
* Meta template review: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review
* Meta supported languages: https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/supported-languages
* Meta interactive templates (button payload): https://developers.facebook.com/docs/whatsapp/api/messages/message-templates/interactive-message-templates
* Meta button webhook: https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/button
* Meta pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
* WhatsApp platform pricing (marketing site): https://whatsappbusiness.com/products/platform-pricing/
