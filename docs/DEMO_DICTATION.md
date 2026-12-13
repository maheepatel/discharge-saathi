# Demo script: one patient, end to end

Wispr types numbers as digits ("99.2", "110/70"), which is what the form reads best.
Use this to run the full flow live: the doctor dictates the discharge, the nurse records the ward round, the family gets WhatsApp.
The names and numbers are made up. Read the dictation as written, at normal speed. Wispr or the mic button both work.

## The patient (type these into New discharge)

| Field | Value |
|---|---|
| Patient name | Lakshmi Devi |
| Age / sex | 42, female |
| Phone (family WhatsApp) | **your own phone**, so you receive the messages |
| Language | Kannada (switch mid-chat to Hindi to show language following) |
| Ward / bed | Medical ward B, bed 12 |
| Admitted | 9 Dec 2026 |
| Discharge | 13 Dec 2026 |
| Treating doctor | Dr. Arvind Rao, MD General Medicine |
| Procedure / reason | Dengue fever |

## 1. Doctor dictation (summary input)

Shortcut: **New discharge → Use demo summary** fills this whole summary. Say every medicine's time as morning / afternoon / night or "three times a day"; "through the day" gets no reminder.

> Discharge summary for Lakshmi Devi, forty two year old female, admitted on ninth December with high grade fever for four days, body pain and headache.
> NS1 antigen positive, diagnosis dengue fever without warning signs.
> Lowest platelet count was sixty two thousand on day five, today platelets are one lakh twenty thousand and rising. Haematocrit stable at thirty eight percent. Blood pressure one ten by seventy, afebrile for the last forty eight hours.
> She is being discharged in stable condition on thirteenth December.
>
> Medicines.
> Tablet Dolo 650, one tablet three times a day after food, only if temperature is above one hundred, for five days.
> ORS, one packet in one litre of water, three times a day, for five days.
> Tablet Pantop 40, one tablet once daily in the morning before breakfast, for five days.
> Tablet Cetirizine 10 mg, one tablet at night, for three days, for itching.
>
> Do not take any painkillers like Brufen, Combiflam, Disprin or aspirin.
> Known allergy to sulfa drugs.
>
> Diet. Drink at least three litres of fluids a day: water, coconut water, buttermilk, soups and fruit juice. Soft home food: rice, dal, khichdi, idli. Avoid oily, spicy and outside food.
>
> Activity. Rest at home for one week. No heavy work, no gym. She can bathe normally from tomorrow.
>
> Warning signs, come back immediately or call one zero eight if: bleeding from gums or nose, black stools, vomiting again and again, severe stomach pain, very sleepy or confused, cold hands and feet, or no urine for six hours.
>
> Follow up in medicine OPD with Dr. Arvind Rao on sixteenth December with a CBC and platelet count report.

**What to check after it fills:**
- Four medicines with days. The formulary check stays quiet because there are no NSAIDs.
- Allergy: sulfa.
- Follow-up: 16 Dec.
- Check-in days: 1, 2, 3, 5, 7 (the dengue plan).

To show the safety check, add "Tablet Brufen 400, twice a day" and watch the **dengue + NSAID** warning appear. Then remove it.

## 2. Nurse values (Nurse visits → Lakshmi Devi → Dengue / fever monitoring)

Shortcut: **Fill demo values** under the Dictate button puts a ready round into the note for the chosen format. Formats with their own demo: vitals, dengue, diabetic, cardiac, post-op, postnatal, wound, discharge note and SBAR. Any other format gets a vitals round. Then press Make draft.

Dictate it as one round. The words in the readings are the ones the form listens for.

> Dengue monitoring, ten a.m.
> Temperature ninety nine point two, pulse ninety two, respiratory rate eighteen, BP one ten by seventy, SpO2 ninety eight percent on room air, alert, pain score two.
> Platelet count one lakh twenty thousand, haematocrit thirty eight.
> Oral intake one thousand two hundred ml, IV fluids five hundred ml, urine output nine hundred ml.
> No warning signs, no bleeding, no abdominal pain, no vomiting.
> Duty doctor informed, Dr. Rao. Plan: continue oral fluids, stop IV after this pint, repeat platelets tomorrow morning, fit for discharge.

**What it should show:**

| Field | Value |
|---|---|
| Temp | 99.2 °F |
| Pulse | 92 |
| RR | 18 |
| BP | 110/70 |
| SpO₂ | 98 %, room air |
| Consciousness | Alert |
| Pain | 2/10 |
| Platelets | 120000 /µL |
| HCT | 38 % |
| Oral | 1200 ml |
| IV | 500 ml |
| Urine | 900 ml |
| NEWS2 | 1 (low; worked out by code) |

**A worrying round, to show the alert colours.** Dictate it as a second record:

> Temperature one hundred and two, pulse one hundred and twenty two, respiratory rate twenty six, BP ninety by sixty, SpO2 ninety three percent, drowsy, pain score seven. Platelets thirty eight thousand, haematocrit forty six. Urine output one hundred ml. Gum bleeding and abdominal pain seen. Informed Dr. Rao.

This should give a high NEWS2 and the dengue warning signs.

## 3. Family side (your phone, WhatsApp)

1. Approve the plan, then scan the QR. You get the Kannada voice summary and the medicine list.
2. Ask in Kannada: "ಊಟದಲ್ಲಿ ಅನ್ನ ತಿನ್ನಬಹುದಾ?" (can she eat rice?). The answer comes from the plan, in Kannada.
3. Ask in Hindi: "kya main Brufen le sakti hoon?". The reply switches to Hindi, and the question goes to the nurse as a "Question for you" card. Reply from the dashboard.
4. Ask "cricket score kya hai?". It is politely declined.
5. Press **Send day 1** on the patient page, then reply "masoodon se khoon aa raha hai" (gum bleeding). You get a red flag on the dashboard and the ward SMS goes through the Android gateway.
