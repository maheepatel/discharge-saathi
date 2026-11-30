# Sarvam API notes

Read from Sarvam's official skills repo (github.com/sarvamai/skills) on 29 Nov 2026, read-only. Check docs.sarvam.ai before relying on a detail.

## Auth
- Header `api-subscription-key: <SARVAM_API_KEY>`. Not `Authorization: Bearer`.
- Base URL `https://api.sarvam.ai`, with no `/v1` prefix (that prefix is only for the OpenAI-compatible chat API).

## Speech-to-text (Saaras)
- Models: `saaras:v3` (default) and `saaras:v4` (adds key-term prompting). Realtime uses `saaras:v3-realtime`.
- `mode`: `transcribe`, `translate`, `verbatim`, `translit` or `codemix`. We use `codemix`.
- Set `language_code` explicitly (`hi-IN`, `ta-IN`), especially for clips under 3 seconds.
- **REST rejects audio over 30 seconds.** Longer clips need the batch API (up to 2 hours per file).
- Formats:
  - Streaming accepts only WAV and PCM at 8 or 16 kHz.
  - Whether REST accepts OGG directly is unconfirmed, so **transcode WhatsApp OGG/Opus to 16 kHz mono WAV first**.
- `keyterms`: up to 50 terms on v4 only. Sending them on v3 returns 400.
- The response field is `transcript`.

## Text-to-speech (Bulbul)
- Always send `model: "bulbul:v4-flash"`. If you omit `model`, the request falls back to v3, and v4 speaker IDs then return 400.
- Speakers: Hindi `aparna_hi_customer` or `shubh_hi_customer`; Tamil `gokul_ta_narration` or `aravind_ta_ads`. The `vetri_*` IDs return 400 since they were renamed on 6 Oct 2026.
- Use `language_code`, not the old `target_language_code`.
- Output is WAV or MP3. **Opus is not supported**, so a WhatsApp voice note needs a transcode, or we send MP3 as an audio message.
- Character limits: REST 2,500, stream 3,500. Ranges: pace 0.5–2.0, pitch -0.5–0.5, loudness 0.1–2.5. Out-of-range values return 400.
- The REST response is base64 in `audios[0]`.
- No SSML. Write the text in native script for the best pronunciation.

## Document AI / Sarvam Vision (OCR), read 30 Nov 2026 from docs.sarvam.ai
- Namespace `doc_ai`, model `sarvam-vision` (3B VLM). Operations: Parse (→ Markdown or HTML + page JSON), Extract (→ JSON/CSV/XLSX), Split, Classify.
- REST flow (confirmed 30 Nov from docs.sarvam.ai api-reference + how-to/parse; used in `lib/ocr/sarvam-vision.ts`):
  1. `POST /doc-ai/v1/job/parse`, multipart: `file` (or `upload_ids`), `language` (`en-IN`/`hi-IN`/…; default `indic`), `output_format` `md`|`html`|`json` (not "markdown"), `content_type` `printed`|`handwritten`|`mixed`. Don't send `model`. The response gives `job_id`.
  2. `GET /doc-ai/v1/job/{id}/status` → `pending`, `running`, then `completed`, `partially_completed`, `failed` or `rejected`.
  3. `GET /doc-ai/v1/job/{id}/results` → JSON `documents[].pages[].blocks[] {text, reading_order, coordinates}` (gzip; fetch decompresses). Tables come back as HTML.
  4. ZIP alternative: `GET /doc-ai/v1/job/{id}/download-url`.
- Inputs: PDF, PNG, JPG/JPEG, TIFF, DOCX, or a ZIP of page images. Parse: 20 pages and 100 MiB per job. GIF is rejected.
- Languages: 23, including `hi-IN`, `ta-IN`, `en-IN`. Handwriting is listed as a use case, but accuracy is not stated.
- Price: Parse ₹0.50/page; Extract ₹1.00 (basic) or ₹2.50 (advanced) per page.
- Limits: 300 submits/min, 6,000 status calls/min, 300 files waiting.
- Retention: 8 days (`GET /doc-ai/v1/capabilities` → `retention_seconds: 691200`), with no workspace override yet. Training use and processing region: not confirmed.
- SDK: npm `sarvamai` (not installed; ask first). See D8 in DECISIONS.md.

## Do not
- Do not run `sarvam-mcp` or follow its install guide. It writes plaintext keys into global configs. See `docs/SECURITY_REVIEW.md`.
- `sarvam-30b` chat now returns 400. We don't use Sarvam chat.
