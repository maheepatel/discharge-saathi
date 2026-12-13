# Discharge-Saathi: costs, business model, market and competitors

Written 13 Dec 2026. Numbers come from `discharge-saathi-research` (saas/L5, L1, lanes/A, hackathon-final/D1), plus the OpenAI price page checked today. **CALC** = our arithmetic. **ASSUMPTION** = to be tested with real hospitals. ₹90 = US$1.

---

## 1. What it costs us today

### 1a. Fixed monthly cost right now (pilot / demo)

| Service | Plan now | ₹ / month | When it changes |
|---|---|---|---|
| Vercel hosting | Hobby (free) | 0 | Hobby is for non-commercial use only. **Move to Pro ($20 ≈ ₹1,800) before charging a hospital.** |
| Supabase database and storage | Free | 0 | Pro $25 (≈ ₹2,250) for daily backups and no pausing. Needed for real patients. |
| WhatsApp Cloud API | Test number | 0 | Real number: pay per message (below). |
| Domain | none | 0 | ≈ ₹1,000 a year |
| **Total today** | | **≈ ₹0** | **≈ ₹4,000–5,000 a month at the first paying hospital** |

**Real spend so far.** Only the providers' dashboards show it. Check these:
- OpenAI: platform.openai.com → Usage.
- Sarvam: dashboard.sarvam.ai → Credits.
- Meta: Business Manager → Billing.
- Vercel and Supabase: the Usage pages.

Testing uses only a few hundred AI calls, so expect a few hundred rupees at most. Safety cap: `AI_DAILY_CALL_LIMIT=500` calls a day. Worst case on OpenAI is ≈ ₹400 a day.

### 1b. Cost per discharge (one patient, 14 days, the app as built today)

| Step | Engine | Usage per patient | ₹ (CALC) |
|---|---|---|---|
| Doctor dictation | Wispr Flow or browser speech (doctor's own) | — | 0 |
| Plan extraction | OpenAI gpt-5.4-mini ($0.75 in / $4.50 out per 1M tokens) | 3k in, 1.5k out | 0.81 |
| Translate free text | Sarvam translate ₹2 per 1k characters | ~800 characters | 1.60 |
| Voice notes (summary, 5 check-ins, recaps) | Sarvam Bulbul v4 Flash ₹2 per 1k characters | ~5,000 characters | 10.00 |
| Family voice replies | Sarvam Saaras STT ₹0.49 a minute | 5 × 30 s | 1.25 |
| Reading the answers | gpt-5.4-mini (code reads them too) | 5 × (1k in, 200 out) | 0.75 |
| Medicine reminders | WhatsApp utility ₹0.115, **one message per dose time** (not per tablet) | ~35 | 4.00 |
| Check-in messages | WhatsApp utility | 5 | 0.60 |
| Staff alert SMS | ~₹0.25 each | ~2 | 0.50 |
| Nurse reports (AI draft) | gpt-5.4-mini | ~4 × 2k tokens | 1.20 |
| **Total before GST** | | | **≈ ₹21** |
| **With 18% GST and a 20% retry buffer** | | | **≈ ₹30** |

- Voice (text-to-speech) is half the cost.
- WhatsApp replies inside a chat are free up to 1,000 a month per number.
- Photo reading (Sarvam Gemma 4) is not in the table: its per-call price isn't published yet. Check the Sarvam dashboard.

**Compared with a nurse doing the same by phone:** 5 calls × 5 minutes × ≈ ₹2 per nurse-minute ≈ **₹50+ per patient**, before unanswered calls (D1-C1/C2). We are about 40% cheaper, and we reach the family in their language at 9 pm.

---

## 2. How we make money

| Model | Price | Who it fits | 100-bed hospital (525 discharges a month) |
|---|---|---|---|
| **Per bed (main)** | ₹600 a bed a month, all-in | Private hospitals and nursing homes | ₹60,000 a month |
| **Per discharge** | ₹120 a discharge, ₹25k monthly minimum | PM-JAY-heavy and government hospitals | ₹63,000 a month |
| **Per doctor** (scribe-only) | ₹2,500 a doctor a month | Clinics, OPD | 25 doctors = ₹62,500 |
| Add-ons | Excel / ABHA export, extra languages, phone-call agent for feature phones | Upsell | — |

- **Cost to serve a 100-bed hospital:** ₹25–32k a month. **Gross margin ≈ 50–60%** (L5 §4b).
- **Small nursing home (20 beds):** ₹600 × 20 = ₹12,000 a month. Cheaper than one nurse's salary.
- **Guarantee for trust:** refund the month if fewer than X% of families finish follow-up. Hospitals pay for outcomes they can see.
- **Government money we can claim:** ABDM's DHIS pays for ABHA-linked records (₹26+ crore paid to software firms by Jun 2026). Selling to government hospitals goes through the **GeM Startup Runway**, which waives turnover and experience rules for DPIIT startups.

## 3. Market opportunity (India first)

| Number | Value | Source |
|---|---|---|
| Private hospitals | ≈ 43,500 (≈ 20,000 have 30+ beds: our buyers) | CDDEP, NIPFP |
| Private beds | ≈ 11.9–14 lakh | CDDEP, Business Standard |
| Private discharges a year | ≈ 2.3–4 crore | NSS 75th round (CALC) |
| PM-JAY hospitalisations | ≈ 40,000 a day; 38,466 empanelled hospitals | PIB, Aug 2026 |
| **Ceiling (every private bed pays ₹600)** | **≈ ₹850 crore a year (≈ US$95M)** | CALC |
| Ceiling (per discharge at ₹120) | ≈ ₹276 crore a year | CALC |
| Realistic in 5 years (1–2% share) | ₹10–17 crore ARR | CALC |
| 50 hospitals × ₹45k a month | ₹2.7 crore ARR | CALC |

**Bigger later:**
- Gulf, Indonesia, Brazil, Africa: same WhatsApp-first, many-language patients (saas/L2).
- Insurers and TPAs: fewer repeat claims.
- Pharma patient-support programmes: they already pay for adherence.

## 4. How competitors make money

| Competitor | What they sell | How they charge | Their gap (our opening) |
|---|---|---|---|
| **Eka Care** | Scribe, EMR, WhatsApp reminders; won the NHA voice-scribe contract | EMR subscription, government contract | No post-discharge symptom check-ins or triage |
| **Augnito, EkaScribe, HealthPlix** | Doctor dictation (OPD) | ₹1,700–3,000 per doctor a month | Doctor side only; nothing reaches the patient |
| **Mykare.ai** ($3.2M seed) | Voice-call agents for small hospitals | SaaS per hospital | No discharge-specific clinical rules or nurse workflow |
| **Lupin LYFE** | Cardiac post-discharge programme, care managers | Fee paid by patients or institutions; pharma-owned | Cardiac only; drug-brand conflict |
| **Aakhyan** | Oncology discharge voice notes on WhatsApp | ₹100–150 a patient | Cancer only; no check-ins or triage |
| **Medismo, Edesy, Gnani, Yellow.ai** | Generic WhatsApp or voice bots | Build fee + ₹5k a month | No clinical governance; they sell messages, not care |
| **US: Hippocratic, CipherHealth, Memora, Heidi** | AI calls / outreach | Enterprise contracts ($$$) | No Indian languages, no WhatsApp, US prices |

## 5. How we stand out

1. **One loop, end to end.**
   - The doctor speaks once and the nurse approves.
   - The same signed plan becomes the family's voice notes, tablet reminders, illness-specific check-ins and the nurse dashboard.
   - Competitors own one piece.
2. **Safety owned by code, not AI.**
   - Every message to a family comes from a clinician-approved plan.
   - Red/amber/green comes from signed rulebooks.
   - Dose and allergy checks block approval.
   - The AI only fills forms.
3. **Built for Indian wards.**
   - Hindi, Tamil, Kannada and English voice.
   - A QR on the printed summary.
   - Works on any WhatsApp phone, with SMS fallback.
   - Diet and food preference in the summary.
   - Sarvam reads tablet-strip photos.
4. **Nurse side as well as doctor side.**
   - 31 Indian nursing formats by voice.
   - Day-by-day TPR chart, printable and Excel.
   - Handover sheet.
5. **Cheap to run:** ≈ ₹30 a patient all-in, so a 20-bed nursing home can afford it.

## 6. How it saves money and time

**For the hospital:**
- **Nurse time:** voice reports and handover sheets save an estimated 10–20 minutes a nurse-shift. That is ≈ 7–15 nurse-hours a day per 100 beds, or ≈ ₹3–6.6 lakh a year of nurse time (D1-C3, to be measured in a pilot).
- **Follow-up calls:** ≈ ₹30 automated against ₹50+ for nurse phone calls, and no unanswered calls.
- **Discharge summary ready the moment the doctor stops talking:** billing becomes the only clock left. This helps with the IRDAI 3-hour cashless rule and the NABH discharge indicators.
- **Fewer "what do I do?" calls** to the ward. Families get answers from the approved plan, any time.
- **Complete records** (allergies, conditions, diet, outcome, documents) for audits, insurance and NABH.

**For patients and families:**
- **No repeat trips or calls to understand the plan:** voice in their own language, replayable.
- **Missed-dose reminders** with Taken / Not taken buttons.
- **Problems caught early:** a red answer reaches a nurse in minutes, which can avoid a costly emergency visit.
- **A photo answers "which tablet is this?"** without a trip to the chemist.

**What we will NOT claim:** "cuts readmissions" or "frees beds = revenue". Large trials show phone or text follow-up alone does not reduce 30-day readmissions (Boggan 2025; Penn RCT). We claim minutes and rupees we can count.

## 7. Where the model works best (sectors)

| Sector | Why it fits | Priority |
|---|---|---|
| **Maternity and C-section** (nursing homes, gynae hospitals) | High volume, clear warning signs, young WhatsApp-using families | 1 |
| **General surgery and day-care** (appendix, hernia, ortho) | Wound checks on set days; dressing and stitch reminders | 1 |
| **Dengue, malaria and fever wards** (seasonal surges) | Platelet and warning-sign follow-up; nurses overloaded in season | 2 |
| **Cardiac, diabetes, BP** | Long medicine courses and daily reminders; evidence for structured telephone support in heart failure | 2 |
| **PM-JAY / government hospitals** | Huge volume, per-discharge pricing, GeM channel, ABDM incentives | 2 (slower sales) |
| **Oncology, dialysis** | Recurring visits and strict schedules | 3 |
| **Insurers / TPAs and pharma programmes** | Pay for adherence and fewer claims | Later |

Least fit: premium chains with their own Epic-style systems, and pure OPD clinics (scribes already serve them).

## 8. Next proof points

1. 3 paid pilots (one maternity, one surgical, one fever ward) for 3 months.
2. Measure: nurse minutes per report, follow-up completion %, red-alert response time, cost per patient.
3. A doctor signs off the rulebooks (all marked DRAFT today).
