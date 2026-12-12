// One place for every model name, limit and timing rule.

export const MODEL = {
  // Default per the Claude API guidance. Change here only.
  extraction: "claude-opus-5-5",
  // Non-streaming default; leaves room for adaptive thinking plus the JSON.
  maxTokens: 16_000,
  // Opus 5.5 defaults to "medium"; set explicitly so a default change can't move it.
  effort: "medium",
  timeoutMs: 60_000,
} as const;

export const LIMITS = {
  // Storage bucket cap. One request is smaller: Vercel rejects bodies over
  // 4.5 MB, so the upload form shrinks photos in the browser first.
  uploadMaxBytes: 10 * 1024 * 1024,
  uploadRequestMaxBytes: 4 * 1024 * 1024,
  docxMaxTextChars: 30_000,
  // Sarvam's REST speech-to-text fails above 30 s; longer notes need its batch API.
  audioMaxSeconds: 30,
  // Sarvam Bulbul REST text limit per request.
  ttsMaxChars: 2500,
  homePlanMaxSentences: 8,
  whatsappTextMaxChars: 4096,
  sttMinConfidence: 0.6,
  sttMaxRetries: 2,
} as const;

export const TIMING = {
  // A red flag nobody marks as called within this window escalates to the ward phone.
  escalateAfterMs: 2 * 60 * 60 * 1000,
  escalateAfterMsDemo: 2 * 60 * 1000,
  // Post-discharge days 3, 6, 9, 12, 15: research E2b caught 97% of simulated wound
  // infections at the same alert load, vs 82% for days 1, 3, 7, 14.
  checkinDays: [3, 6, 9, 12, 15] as const,
  retentionDays: 30,
} as const;

// Sarvam models and voices. Speaker IDs must match the model or the API returns 400.
export const SARVAM = {
  baseUrl: "https://api.sarvam.ai",
  sttModel: "saaras:v3",
  sttMode: "codemix",
  ttsModel: "bulbul:v4-flash",
  // kn-IN and en-IN voices: pick a bulbul:v4 speaker ID from docs.sarvam.ai before
  // use (a wrong ID returns 400). null = no voice yet; send text only.
  speakers: { "hi-IN": "aparna_hi_customer", "ta-IN": "gokul_ta_narration", "kn-IN": "chaitra_kn_conversation", "en-IN": "ishita_en_medical" } as Record<
    Language,
    string | null
  >,
  ttsSampleRate: 16000,
} as const;

export const LANGUAGES = ["hi-IN", "ta-IN", "kn-IN", "en-IN"] as const;
export type Language = (typeof LANGUAGES)[number];

// One source for how each language is shown on every screen.
export const LANGUAGE_INFO: Record<Language, { label: string; native: string; short: string }> = {
  "hi-IN": { label: "Hindi", native: "हिंदी", short: "हिं" },
  "ta-IN": { label: "Tamil", native: "தமிழ்", short: "த" },
  "kn-IN": { label: "Kannada", native: "ಕನ್ನಡ", short: "ಕ" },
  "en-IN": { label: "English", native: "English", short: "En" },
};
