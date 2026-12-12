import type { Language } from "@/lib/config/constants";

// Doctor appointments, booked by the family on WhatsApp by voice or text.
// Pure helpers (unit-tested): OPD hours, free slots, the words, intent.
// OPD hours are one config for now (Mon-Sat, 10:00-13:00 and 17:00-19:00 IST,
// 15-minute slots); a hospital setting can replace OPD_HOURS later.
// ⚠️ Tamil and Kannada wording needs a native speaker's review before real use.

export const OPD_HOURS = {
  days: [1, 2, 3, 4, 5, 6] as const, // Monday..Saturday (0 = Sunday)
  sessions: [
    { from: 10 * 60, to: 13 * 60 },
    { from: 17 * 60, to: 19 * 60 },
  ],
  slotMinutes: 15,
  // Never offer a slot starting sooner than this (time to reach the hospital).
  leadMinutes: 60,
  daysAhead: 14,
};

export type OpdHours = { days: readonly number[]; sessions: { from: number; to: number }[]; slotMinutes: number; leadMinutes: number; daysAhead: number };

/** Hospital settings (hospitals.settings.opd, edited on /settings) → OPD hours; anything missing or invalid keeps the default. */
export function opdFromSettings(settings: unknown): OpdHours {
  const o = (settings as { opd?: { days?: unknown; sessions?: unknown; slotMinutes?: unknown } } | null)?.opd;
  const days = Array.isArray(o?.days) ? o.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : null;
  const sessions = Array.isArray(o?.sessions)
    ? o.sessions.filter((x): x is { from: number; to: number } => Boolean(x) && Number.isInteger(x.from) && Number.isInteger(x.to) && x.from >= 0 && x.to <= 24 * 60 && x.to > x.from).slice(0, 4)
    : null;
  const slot = typeof o?.slotMinutes === "number" && [5, 10, 15, 20, 30, 60].includes(o.slotMinutes) ? o.slotMinutes : null;
  return { ...OPD_HOURS, days: days?.length ? days : OPD_HOURS.days, sessions: sessions?.length ? sessions : OPD_HOURS.sessions, slotMinutes: slot ?? OPD_HOURS.slotMinutes };
}

export type DayPart = "morning" | "afternoon" | "evening";
const IST_MS = 5.5 * 3_600_000;

/** An IST date + minutes after midnight → the UTC instant. */
export function istInstant(dateIso: string, minutes: number): Date {
  return new Date(Date.parse(`${dateIso}T00:00:00Z`) + minutes * 60_000 - IST_MS);
}

const istDate = (t: number) => new Date(t + IST_MS).toISOString().slice(0, 10);

/**
 * The first `count` free slots from `now`, on `preferredDate` if given (and
 * inside `part` of the day), else the soonest days. `taken` = start times
 * already booked (ISO). Returns ISO instants.
 */
export function freeSlots(opts: { now: number; taken: string[]; count: number; preferredDate?: string | null; part?: DayPart | null; hours?: OpdHours }): string[] {
  const H = opts.hours ?? OPD_HOURS;
  const taken = new Set(opts.taken.map((t) => new Date(t).toISOString()));
  const earliest = opts.now + H.leadMinutes * 60_000;
  const out: string[] = [];
  const today = istDate(opts.now);
  const start = opts.preferredDate && opts.preferredDate >= today ? opts.preferredDate : today;
  for (let d = 0; d < H.daysAhead && out.length < opts.count; d++) {
    const date = istDate(Date.parse(`${start}T00:00:00Z`) + d * 86_400_000 + 12 * 3_600_000 - IST_MS);
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (!(H.days as readonly number[]).includes(weekday)) continue;
    for (const s of H.sessions) {
      for (let m = s.from; m + H.slotMinutes <= s.to && out.length < opts.count; m += H.slotMinutes) {
        if (opts.part && d === 0 && opts.preferredDate && partOf(m) !== opts.part) continue;
        const t = istInstant(date, m);
        if (t.getTime() < earliest || taken.has(t.toISOString())) continue;
        out.push(t.toISOString());
      }
    }
    // A preferred day with nothing free in that part of the day: fall through to the next days.
  }
  return out;
}

function partOf(minutes: number): DayPart {
  return minutes < 12 * 60 ? "morning" : minutes < 16 * 60 ? "afternoon" : "evening";
}

/** True if this ISO instant is a real OPD slot (a tapped id is never trusted blindly). */
export function isOpdSlot(iso: string, now: number, H: OpdHours = OPD_HOURS): boolean {
  const t = Date.parse(iso);
  if (!Number.isFinite(t) || t < now || t > now + (H.daysAhead + 1) * 86_400_000) return false;
  const ist = new Date(t + IST_MS);
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  if (!(H.days as readonly number[]).includes(ist.getUTCDay()) || ist.getUTCSeconds() || ist.getUTCMilliseconds() || minutes % H.slotMinutes) return false;
  return H.sessions.some((s) => minutes >= s.from && minutes + H.slotMinutes <= s.to);
}

const LOCALE: Record<Language, string> = { "hi-IN": "hi-IN", "ta-IN": "ta-IN", "kn-IN": "kn-IN", "en-IN": "en-IN" };

/** "शुक्र, 13 दिस, 10:30 am" (short, fits a list row of 24 characters). */
export function slotLabel(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** "शुक्रवार, 13 दिसंबर, सुबह 10:30" style, for the confirmation and the voice note. */
export function slotLong(iso: string, lang: Language): string {
  return new Intl.DateTimeFormat(LOCALE[lang], { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

// The family asks to see the doctor, book, change or cancel a visit.
const BOOK = /appointment|appoint|\bbook\b|booking|\bslot\b|reschedul|doctor (se|ko) milna|milna hai|dikhana hai|अपॉइंटमेंट|अपोइंटमेंट|डॉक्टर से मिल|डॉक्टर को दिखा|दिखाना है|मिलना है|समय चाहिए|टाइम चाहिए|சந்திப்பு|அப்பாயிண்ட்மெண்ட்|டாக்டரைப் பார்க்க|ಅಪಾಯಿಂಟ್‌?ಮೆಂಟ್|ವೈದ್ಯರನ್ನು ಭೇಟಿ|ಡಾಕ್ಟರ್ ನೋಡ/i;
const CANCEL = /\bcancel\b|रद्द|कैंसल|नहीं आ (पाएँगे|सकते)|ரத்து|ರದ್ದು/i;

export function appointmentIntent(text: string): "book" | "cancel" | null {
  const t = text.trim();
  if (!t || t.length > 600) return null;
  if (CANCEL.test(t) && /appointment|अपॉइंटमेंट|मिलना|visit|சந்திப்பு|ಅಪಾಯಿಂಟ್/i.test(t)) return "cancel";
  return BOOK.test(t) ? "book" : null;
}

/** "kal", "tomorrow", "parso", weekday names → a date; and morning/evening. Code fallback when no model. */
export function parsePreferred(text: string, now: number): { date: string | null; part: DayPart | null } {
  const t = text.toLowerCase();
  const today = istDate(now);
  const plus = (n: number) => istDate(Date.parse(`${today}T12:00:00Z`) - IST_MS + n * 86_400_000);
  let date: string | null = null;
  if (/parso|परसों|day after tomorrow|நாளை மறுநாள்|ನಾಡಿದ್ದು/.test(t)) date = plus(2);
  else if (/\bkal\b|कल|tomorrow|நாளை|ನಾಳೆ/.test(t)) date = plus(1);
  else if (/\baaj\b|आज|today|இன்று|ಇಂದು/.test(t)) date = today;
  const part: DayPart | null = /subah|सुबह|morning|காலை|ಬೆಳಿಗ್ಗೆ/.test(t)
    ? "morning"
    : /shaam|शाम|evening|மாலை|ಸಂಜೆ/.test(t)
      ? "evening"
      : /dopahar|दोपहर|afternoon|மதியம்|ಮಧ್ಯಾಹ್ನ/.test(t)
        ? "afternoon"
        : null;
  return { date, part };
}

/** Free times as plain text when the tappable list is refused: the family calls to confirm one. */
export const CALL_TO_BOOK: Record<Language, (phone: string | null) => string> = {
  "hi-IN": (p) => `इनमें से कोई समय बुक करने के लिए अस्पताल को फ़ोन करें${p ? `: ${p}` : ""}।`,
  "ta-IN": (p) => `இந்த நேரங்களில் ஒன்றை பதிவு செய்ய மருத்துவமனையை அழையுங்கள்${p ? `: ${p}` : ""}.`,
  "kn-IN": (p) => `ಈ ಸಮಯಗಳಲ್ಲಿ ಒಂದನ್ನು ಬುಕ್ ಮಾಡಲು ಆಸ್ಪತ್ರೆಗೆ ಕರೆ ಮಾಡಿ${p ? `: ${p}` : ""}.`,
  "en-IN": (p) => `To book one of these times, call the hospital${p ? `: ${p}` : ""}.`,
};

const T: Record<Language, { pick: string; button: string; booked: (when: string, doc: string | null) => string; gone: string; none: string; cancelled: string; noBooking: string; voicePick: string }> = {
  "hi-IN": {
    pick: "*डॉक्टर से मिलने का समय चुनें*\nनीचे *समय देखें* दबाएँ और अपना समय चुनें।",
    button: "समय देखें",
    booked: (w, d) => `*आपका समय पक्का हो गया*\n${w}${d ? `\n${d}` : ""}\n\nयह पर्चा और दवाइयाँ साथ लाएँ। समय बदलना हो तो लिखें या बोलें: *समय बदलना है*`,
    gone: "माफ़ कीजिए, यह समय अभी किसी और ने ले लिया। दूसरा समय चुनें।",
    none: "माफ़ कीजिए, अगले दो हफ़्ते में कोई खाली समय नहीं है। कृपया अस्पताल को फ़ोन करें।",
    cancelled: "आपका डॉक्टर से मिलने का समय रद्द कर दिया गया है। नया समय चाहिए तो लिखें या बोलें: *डॉक्टर से मिलना है*",
    noBooking: "आपका कोई समय बुक नहीं है।",
    voicePick: "डॉक्टर से मिलने के लिए नीचे दिए गए समय में से एक चुनें।",
  },
  "ta-IN": {
    pick: "*மருத்துவரைப் பார்க்க நேரம் தேர்ந்தெடுங்கள்*\nகீழே *நேரம் பார்க்க* அழுத்துங்கள்.",
    button: "நேரம் பார்க்க",
    booked: (w, d) => `*உங்கள் நேரம் உறுதி*\n${w}${d ? `\n${d}` : ""}\n\nஇந்த சீட்டையும் மருந்துகளையும் கொண்டு வாருங்கள்.`,
    gone: "மன்னிக்கவும், இந்த நேரம் வேறொருவருக்கு போய்விட்டது. வேறு நேரம் தேர்ந்தெடுங்கள்.",
    none: "மன்னிக்கவும், அடுத்த இரண்டு வாரங்களில் நேரம் இல்லை. மருத்துவமனையை அழையுங்கள்.",
    cancelled: "உங்கள் சந்திப்பு ரத்து செய்யப்பட்டது.",
    noBooking: "உங்களுக்கு எந்த சந்திப்பும் பதிவு இல்லை.",
    voicePick: "மருத்துவரைப் பார்க்க கீழே உள்ள நேரங்களில் ஒன்றைத் தேர்ந்தெடுங்கள்.",
  },
  "kn-IN": {
    pick: "*ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡುವ ಸಮಯ ಆರಿಸಿ*\nಕೆಳಗೆ *ಸಮಯ ನೋಡಿ* ಒತ್ತಿ.",
    button: "ಸಮಯ ನೋಡಿ",
    booked: (w, d) => `*ನಿಮ್ಮ ಸಮಯ ಖಚಿತವಾಗಿದೆ*\n${w}${d ? `\n${d}` : ""}\n\nಈ ಚೀಟಿ ಮತ್ತು ಔಷಧಿಗಳನ್ನು ತನ್ನಿ.`,
    gone: "ಕ್ಷಮಿಸಿ, ಈ ಸಮಯ ಬೇರೆಯವರಿಗೆ ಹೋಗಿದೆ. ಬೇರೆ ಸಮಯ ಆರಿಸಿ.",
    none: "ಕ್ಷಮಿಸಿ, ಮುಂದಿನ ಎರಡು ವಾರಗಳಲ್ಲಿ ಸಮಯ ಇಲ್ಲ. ಆಸ್ಪತ್ರೆಗೆ ಕರೆ ಮಾಡಿ.",
    cancelled: "ನಿಮ್ಮ ಭೇಟಿಯನ್ನು ರದ್ದು ಮಾಡಲಾಗಿದೆ.",
    noBooking: "ನಿಮಗೆ ಯಾವುದೇ ಭೇಟಿ ಬುಕ್ ಆಗಿಲ್ಲ.",
    voicePick: "ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಲು ಕೆಳಗಿನ ಸಮಯಗಳಲ್ಲಿ ಒಂದನ್ನು ಆರಿಸಿ.",
  },
  "en-IN": {
    pick: "*Choose a time to see the doctor*\nTap *See times* below and pick one.",
    button: "See times",
    booked: (w, d) => `*Your appointment is booked*\n${w}${d ? `\n${d}` : ""}\n\nBring this paper and your medicines. To change it, write or say: *change my appointment*`,
    gone: "Sorry, someone just took that time. Please pick another.",
    none: "Sorry, there is no free time in the next two weeks. Please call the hospital.",
    cancelled: "Your appointment is cancelled. For a new one, write or say: *book appointment*",
    noBooking: "You have no appointment booked.",
    voicePick: "To see the doctor, pick one of the times below.",
  },
};

export const apptText = (lang: Language) => T[lang];

/** "appt|2026-12-13T05:00:00.000Z" → the instant, or null. */
export function parseApptTap(text: string | undefined): string | null {
  const m = /^appt\|(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z)$/.exec((text ?? "").trim());
  return m ? m[1]! : null;
}

const REMIND: Record<Language, (when: string) => string> = {
  "hi-IN": (w) => `*कल डॉक्टर से मिलना है*\n${w}\nयह पर्चा और दवाइयाँ साथ लाएँ।`,
  "ta-IN": (w) => `*நாளை மருத்துவரைப் பார்க்க வேண்டும்*\n${w}\nஇந்த சீட்டையும் மருந்துகளையும் கொண்டு வாருங்கள்.`,
  "kn-IN": (w) => `*ನಾಳೆ ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಬೇಕು*\n${w}\nಈ ಚೀಟಿ ಮತ್ತು ಔಷಧಿಗಳನ್ನು ತನ್ನಿ.`,
  "en-IN": (w) => `*Doctor visit tomorrow*\n${w}\nBring this paper and your medicines.`,
};

/** The day-before reminder, or null if the appointment is not tomorrow (IST). */
export function appointmentReminder(iso: string, lang: Language, now: number): string | null {
  const tomorrow = istDate(Date.parse(`${istDate(now)}T12:00:00Z`) - IST_MS + 86_400_000);
  return istDate(Date.parse(iso)) === tomorrow ? REMIND[lang](slotLong(iso, lang)) : null;
}

// Symptom words in a booking message ("bukhar hai, doctor se milna hai"). The
// booking still happens, but the message also goes through the check-in rules
// so a warning sign is never hidden behind a booking (patient-safety rule).
const SYMPTOM = /fever|bukha?a?r|pain|dard|bleed|khoon|blood|vomit|ulti|swell|sujan|pus|paani nikal|chakkar|dizzy|breath|saans|बुखार|दर्द|खून|उल्टी|सूजन|मवाद|चक्कर|सांस|साँस|காய்ச்சல்|வலி|இரத்த|வாந்தி|ಜ್ವರ|ನೋವು|ರಕ್ತ|ವಾಂತಿ/i;

export function mentionsSymptoms(text: string): boolean {
  return SYMPTOM.test(text);
}
