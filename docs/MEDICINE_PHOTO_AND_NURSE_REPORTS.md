# Tablet photo on WhatsApp + Nurse visit reports: system design

*13 Dec 2026. Two features: (1) a family sends a photo of a tablet strip, bottle or box on WhatsApp and asks "which tablet is this / what is it for / which one is for fever"; (2) nurses dictate any nursing report into the right format, check a draft, approve, save and print.*

## 1. Tablet photo on WhatsApp

### Flow

```mermaid
sequenceDiagram
    autonumber
    participant F as Family (WhatsApp)
    participant M as Meta Cloud API
    participant W as /api/whatsapp/webhook
    participant Q as inbound_messages queue
    participant A as Agent (handleMedicinePhoto)
    participant SC as Sarvam image chat (gemma4)
    participant SV as Sarvam Vision (Document AI parse)
    participant P as Approved plan (DB)
    participant T as Sarvam translate + TTS

    F->>M: Photo of strip/box + caption "ye kaunsi tablet hai?"
    M->>W: webhook (type=image, image.id, caption), signed
    W->>W: verify X-Hub-Signature-256
    W->>Q: save (audio_id = "img:<media id>", text = caption)
    W-->>M: 200 OK (fast)
    Q->>A: drain (retries with backoff if Sarvam/Meta is down)
    A->>P: find patient by phone, must be nurse-approved
    A->>M: download media (Meta CDN only, max 5 MB)
    par read the photo two ways
        A->>SC: image as base64 data URI + "report only printed names" prompt
        SC-->>A: JSON {is_medicine, kind, names[], strengths[], readable}
    and
        A->>SV: parse job (image, en-IN) → poll → results
        SV-->>A: printed text in reading order
    end
    A->>A: CODE: match names/text to plan medicines (brands→generic, 1-letter OCR slack)
    A->>A: CODE: answer from plan only (dose, times, until date) + fixed "used for" table
    A->>T: translate to family language, speak it
    A->>M: voice note + text
    M->>F: "This is Paracetamol 500 mg from your hospital's list. Morning 1, night 1, after food..."
```

### Architecture

```mermaid
flowchart LR
    subgraph Phone
      F[Family WhatsApp]
    end
    subgraph Meta
      CA[Cloud API]
    end
    subgraph Vercel["Our server (Next.js on Vercel)"]
      WH[Webhook<br/>signature check] --> IQ[(inbound_messages<br/>durable queue)]
      IQ --> AG[WhatsApp agent]
      AG --> MP[lib/vision/medicine-photo.ts<br/>match + answer: CODE ONLY]
      AG --> SI[lib/vision/sarvam-image.ts]
    end
    subgraph Sarvam
      S1[Image chat<br/>model gemma4<br/>/v2/chat/completions]
      S2[Sarvam Vision<br/>/doc-ai/v1/job/parse]
      S3[Translate + Bulbul TTS]
    end
    DB[(Supabase<br/>approved plan)]
    F <--> CA
    CA -- image webhook --> WH
    SI --> S1
    SI --> S2
    MP --> DB
    AG --> S3
    AG -- voice + text --> CA
```

### Safety rules (enforced in code, tested in `tests/unit/medicine-photo.test.ts`)

| Case | What the family gets |
|---|---|
| Name read, on the plan | Name + dose, the plan's own times and end date, plain "used for" line |
| "Which is for fever / pain?" | Only plan medicines whose fixed use says fever / pain; else "none in this photo, ask your nurse" |
| Name read, NOT on the plan | "It is NOT on your hospital's medicine list. Don't take it unless your doctor or nurse says so." |
| Loose tablet, no print | Never identified from colour or shape: "send the strip or box, or show your nurse" |
| Unreadable / not a medicine | Ask for a clearer photo, name facing the camera, good light |
| Sarvam down | Retried later from the queue; on the last try a polite "could not read" message |

- The model only **reads** (names, strengths, kind). It never decides dose or gives advice; the reply is assembled by code from the nurse-approved plan.
- Photos are held in memory only during the calls; never stored, never logged. Logs carry the outcome only.
- Unlinked numbers get nothing; unapproved plans get the usual "not ready yet" reply.
- Both Sarvam reads run in parallel: the chat model understands the scene (strip vs loose tablet), Sarvam Vision reads small and Indian-language print. Either one alone is enough.

### Config

- `SARVAM_API_KEY` (already used for voice).
- `SARVAM_VISION_CHAT_MODEL` (optional, default `gemma4`, Sarvam's image chat model).
- No new table: the queue keeps the photo's media id in `audio_id` as `img:<id>`.

## 2. Nurse visits (`/nursing`)

```mermaid
flowchart TD
    A[Nurse opens Nurse visits] --> B[Search patient by name or ID]
    B --> C[Patient type guessed from diagnosis<br/>nurse can change]
    C --> D{Report format chosen?}
    D -- no --> R[Reminder banner after 15 s<br/>dictation locked until chosen]
    R --> D
    D -- yes --> E[Dictate: Wispr or browser mic, or type<br/>say 'done report' to finish]
    E --> F[/api/nursing/draft/]
    F --> G[Rules extractor: numbers, BP, choices, text<br/>+ AI fill when available, checked by code]
    G --> H[Preview form: every field editable<br/>NEWS2 / Morse / Braden / GCS / balance by code<br/>red warnings, unclear values]
    H --> I{Nurse approves?}
    I -- edit --> H
    I -- approve --> J[/api/nursing/reports/ → nurse_reports table/]
    J --> K[Patient page: Nurse reports + Print]
    H --> P[Print draft]
```

31 formats (`lib/nursing/templates.ts`): vitals + NEWS2 (TPR chart), admission assessment (NABH: UHID, allergies, current medicines, Morse, Braden, nutrition, psychosocial), SOAP shift note, FDAR focus note, SBAR, nursing care plan, intake/output, medicines given (MAR), post-op, pre-op checklist, WHO surgical safety checklist, dengue monitoring, diabetic chart, post-natal, labour (partograph entries), newborn, child obs, cardiac, neuro (GCS), ICU flow sheet, wound care, fall and pressure risk, IV cannula (VIP), blood transfusion, emergency triage (ABCDE, MLC), OPD triage slip, minor procedure / injection register, day-care observation, dialysis, chemotherapy, discharge / transfer note.

Hospital settings (`/settings`): name, city, address, ward phone, WhatsApp number. Used on reports, printouts, QR cards and WhatsApp. Admin-only in real mode (RLS policy in migration 0011).

## Sources

- Sarvam docs: [Sarvam Vision](https://docs.sarvam.ai/api/getting-started/models/sarvam-vision), [image chat model (Gemma 4 31B, id `gemma4`)](https://docs.sarvam.ai/api/getting-started/models/open-source/gemma-4-31b), [Document AI overview](https://docs.sarvam.ai/api-reference-docs/api-guides-tutorials/document-intelligence/overview)
- NEWS2: [RCP NEWS2 chart](https://www.rcp.ac.uk/resources/national-early-warning-score-news-2/), [NHS Gloucestershire NEWS2 chart](https://gloshospitals.nhs.uk/media/documents/NEWS_2_CHART.pdf)
- Morse Fall Scale: [VA falls toolkit](https://patientsafety.va.gov/patientsafety/docs/fallsToolkit/morse_falls_pocket_card.pdf)
- Dengue monitoring: [CDC clinical care of dengue](https://www.cdc.gov/dengue/hcp/clinical-care/)
- NABH nursing records (secondary): [staff nurse roles in NABH hospitals](https://medicalnabh.blogspot.com/2025/07/roles-and-responsibilities-of-staff.html)
