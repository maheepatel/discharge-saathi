# Test files (all made-up data)

Every name, number and date here is invented. Use them to try each feature without real patient data.

| File | Try it on | What should happen |
|---|---|---|
| `discharge-summary-english.pdf` | New discharge → Upload | Sarvam Document AI reads it; medicines, warning signs and the 04-12 follow-up fill in |
| `discharge-summary-english-photo.jpg` | Upload (a tilted phone photo) | Same as the PDF, from a photo |
| `discharge-summary-hindi.pdf` / `-hindi-photo.jpg` | Upload | Devanagari read by Sarvam; fields come back filled |
| `discharge-summary-english.docx` | Upload (Word) | Text read directly, no OCR needed |
| `discharge-list.xlsx` / `.csv` | Patients → Import list | 5 rows added; the last row is rejected (bad phone, unknown language) |

## Wispr Flow dictation (hands-free)

Open **New discharge**; the voice box is already focused. Press the Wispr Flow key and say it in one go:

> "Priya Sharma, phone 98765 43210, Hindi, discharged today after C-section. Paracetamol 650 one-one-one for five days, Cefuroxime 500 twice a day for five days, iron folic acid at night for three months. Warning signs fever, pus from stitches, heavy bleeding. Stitch check in seven days with Dr Anjali Rao. Create draft."

Hinglish works too: *"Sunita Yadav, 91234 56780, Hindi, aaj discharge, paracetamol 650 din mein teen baar paanch din, … bas."*

Ending with **"create draft"**, **"submit"**, **"done"** or **"bas"** submits the form by itself.

## WhatsApp replies to test the check-in

| Send | Result |
|---|---|
| `START <code from the card>` | Phone linked, medicine table arrives, check-in starts |
| `no fever, wound is clean, pain 3` | Green |
| `halka bukhar hai, pain 5` | Amber: the nurse sees a flag |
| `bahut khoon aa raha hai` | Red: 108 advice, ward alerted (SMS if WhatsApp fails) |
