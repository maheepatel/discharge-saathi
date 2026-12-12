import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { doseCode } from "@/lib/text/dose-code";
import { doseSlots, familyAmount } from "@/lib/text/patient-dose";

// The family's medicine list, laid out like AHRQ's "My Medicines List"
// (ahrq.gov/health-literacy/improve/pharmacy/medicine-list.html), built on its
// Universal Medication Schedule: one block per medicine, the amount written
// against each fixed time of day ("Morning: 1 tablet"), never "twice daily".
// No emoji and no codes like 1-0-1. The course is shown as the last date
// ("till 15 December"), not "3 days", which families found confusing.
// Built by code from the APPROVED plan only, never by the model.
// ⚠️ Tamil and Kannada wording needs a native speaker's review before real use.

export type Slot = "morning" | "afternoon" | "night";
export const SLOTS: readonly Slot[] = ["morning", "afternoon", "night"];
type Med = PlanFields["medicines"][number];

type Words = {
  title: string;
  slots: Record<Slot, string>;
  none: string;
  before: string;
  after: string;
  sos: string;
  when: string;
  until: (date: string) => string;
  warn: string;
  visit: string;
  emergency: string;
  locale: string;
  // Spoken script pieces.
  hello: (hospital: string) => string;
  takeAt: (slot: string) => string;
  item: (name: string, amount: string, food: string | null) => string;
  untilSpoken: (date: string) => string;
  sosSpoken: (names: string) => string;
  otherSpoken: (name: string, amount: string, when: string) => string;
  warnSpoken: (signs: string) => string;
  visitSpoken: (date: string, doctor: string | null) => string;
  emergencySpoken: string;
  and: string;
  half: string;
};

const W: Record<Language, Words> = {
  "hi-IN": {
    title: "दवाइयों की सूची",
    slots: { morning: "सुबह", afternoon: "दोपहर", night: "रात" },
    none: "नहीं",
    before: "खाने से पहले",
    after: "खाने के बाद",
    sos: "ज़रूरत हो तभी",
    when: "कब",
    until: (d) => `${d} तक लेनी है`,
    warn: "इनमें से कुछ भी हो तो तुरंत अस्पताल आएँ",
    visit: "अगली बार डॉक्टर से मिलना",
    emergency: "इमरजेंसी में 108 पर फ़ोन करें",
    locale: "hi-IN",
    hello: (h) => `नमस्ते। यह ${h} से आपकी छुट्टी की जानकारी है।`,
    takeAt: (s) => `${s}:`,
    item: (n, a, f) => `${n}, ${a}${f ? `, ${f}` : ""}`,
    untilSpoken: (d) => `ये दवाइयाँ ${d} तक लेनी हैं।`,
    sosSpoken: (n) => `${n} सिर्फ़ ज़रूरत होने पर लेनी है।`,
    otherSpoken: (n, a, w) => `${n}, ${a}, ${w}।`,
    warnSpoken: (s) => `अगर ${s} हो, तो तुरंत अस्पताल आएँ।`,
    visitSpoken: (d, doc) => `अगली बार डॉक्टर से ${d} को मिलना है${doc ? `, ${doc} से` : ""}।`,
    emergencySpoken: "इमरजेंसी में 108 पर फ़ोन करें।",
    and: "और",
    half: "आधी",
  },
  "ta-IN": {
    title: "மருந்துப் பட்டியல்",
    slots: { morning: "காலை", afternoon: "மதியம்", night: "இரவு" },
    none: "இல்லை",
    before: "சாப்பாட்டுக்கு முன்",
    after: "சாப்பாட்டுக்குப் பின்",
    sos: "தேவைப்பட்டால் மட்டும்",
    when: "எப்போது",
    until: (d) => `${d} வரை சாப்பிட வேண்டும்`,
    warn: "இவற்றில் ஏதாவது இருந்தால் உடனே மருத்துவமனைக்கு வாருங்கள்",
    visit: "அடுத்த மருத்துவர் சந்திப்பு",
    emergency: "அவசரத்துக்கு 108 அழையுங்கள்",
    locale: "ta-IN",
    hello: (h) => `வணக்கம். இது ${h} மருத்துவமனையிலிருந்து உங்கள் டிஸ்சார்ஜ் விவரம்.`,
    takeAt: (s) => `${s}:`,
    item: (n, a, f) => `${n}, ${a}${f ? `, ${f}` : ""}`,
    untilSpoken: (d) => `இந்த மருந்துகளை ${d} வரை சாப்பிட வேண்டும்.`,
    sosSpoken: (n) => `${n} தேவைப்பட்டால் மட்டும்.`,
    otherSpoken: (n, a, w) => `${n}, ${a}, ${w}.`,
    warnSpoken: (s) => `${s} இருந்தால், உடனே மருத்துவமனைக்கு வாருங்கள்.`,
    visitSpoken: (d, doc) => `அடுத்த மருத்துவர் சந்திப்பு ${d}${doc ? `, ${doc}` : ""}.`,
    emergencySpoken: "அவசரத்துக்கு 108 அழையுங்கள்.",
    and: "மற்றும்",
    half: "அரை",
  },
  "kn-IN": {
    title: "ಔಷಧಿಗಳ ಪಟ್ಟಿ",
    slots: { morning: "ಬೆಳಿಗ್ಗೆ", afternoon: "ಮಧ್ಯಾಹ್ನ", night: "ರಾತ್ರಿ" },
    none: "ಇಲ್ಲ",
    before: "ಊಟಕ್ಕೆ ಮೊದಲು",
    after: "ಊಟದ ನಂತರ",
    sos: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ",
    when: "ಯಾವಾಗ",
    until: (d) => `${d} ವರೆಗೆ ತೆಗೆದುಕೊಳ್ಳಿ`,
    warn: "ಇವುಗಳಲ್ಲಿ ಯಾವುದಾದರೂ ಇದ್ದರೆ ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ",
    visit: "ಮುಂದಿನ ವೈದ್ಯರ ಭೇಟಿ",
    emergency: "ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ",
    locale: "kn-IN",
    hello: (h) => `ನಮಸ್ಕಾರ. ಇದು ${h} ಆಸ್ಪತ್ರೆಯಿಂದ ನಿಮ್ಮ ಡಿಸ್ಚಾರ್ಜ್ ಮಾಹಿತಿ.`,
    takeAt: (s) => `${s}:`,
    item: (n, a, f) => `${n}, ${a}${f ? `, ${f}` : ""}`,
    untilSpoken: (d) => `ಈ ಔಷಧಿಗಳನ್ನು ${d} ವರೆಗೆ ತೆಗೆದುಕೊಳ್ಳಿ.`,
    sosSpoken: (n) => `${n} ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ.`,
    otherSpoken: (n, a, w) => `${n}, ${a}, ${w}.`,
    warnSpoken: (s) => `${s} ಇದ್ದರೆ, ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.`,
    visitSpoken: (d, doc) => `ಮುಂದಿನ ವೈದ್ಯರ ಭೇಟಿ ${d}${doc ? `, ${doc}` : ""}.`,
    emergencySpoken: "ತುರ್ತು ಸಂದರ್ಭದಲ್ಲಿ 108 ಗೆ ಕರೆ ಮಾಡಿ.",
    and: "ಮತ್ತು",
    half: "ಅರ್ಧ",
  },
  "en-IN": {
    title: "Your medicine list",
    slots: { morning: "Morning", afternoon: "Afternoon", night: "Night" },
    none: "No",
    before: "Before food",
    after: "After food",
    sos: "Only when needed",
    when: "When",
    until: (d) => `Take till ${d}`,
    warn: "Come to the hospital at once if you have any of these",
    visit: "Next doctor visit",
    emergency: "In an emergency, call 108",
    locale: "en-IN",
    hello: (h) => `Hello. This is your discharge information from ${h}.`,
    takeAt: (s) => `${s}:`,
    item: (n, a, f) => `${n}, ${a}${f ? `, ${f.toLowerCase()}` : ""}`,
    untilSpoken: (d) => `Take these medicines till ${d}.`,
    sosSpoken: (n) => `${n}, only when needed.`,
    otherSpoken: (n, a, w) => `${n}, ${a}, ${w}.`,
    warnSpoken: (s) => `If you have ${s}, come to the hospital at once.`,
    visitSpoken: (d, doc) => `Your next doctor visit is on ${d}${doc ? `, with ${doc}` : ""}.`,
    emergencySpoken: "In an emergency, call 108.",
    and: "and",
    half: "half",
  },
};

export const chartWords = (lang: Language) => W[lang];

/** Discharge day + N days. Day 1 is the day after discharge (same as the reminders). */
export function courseEndIso(dischargeIso: string | null, days: number | null): string | null {
  if (!dischargeIso || !days || !/^\d{4}-\d{2}-\d{2}$/.test(dischargeIso)) return null;
  const t = Date.parse(`${dischargeIso}T00:00:00Z`) + days * 86_400_000;
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

/** "15 दिसंबर", "15 December": the date the way a family says it. */
export function friendlyDate(iso: string, lang: Language, weekday = false): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(W[lang].locale, { day: "numeric", month: "long", ...(weekday ? { weekday: "long" } : {}), timeZone: "UTC" }).format(d);
}

function food(m: Med, lang: Language): string | null {
  const f = doseCode(m.frequency).food;
  return f === "Before food" ? W[lang].before : f === "After food" ? W[lang].after : null;
}

function until(m: Med, lang: Language, dischargeIso: string | null): string | null {
  const end = courseEndIso(dischargeIso, m.days);
  if (end) return W[lang].until(friendlyDate(end, lang));
  return null;
}

/** The plan as one WhatsApp message in the medicine-list format. */
export function medicineChart(fields: PlanFields, lang: Language, hospital: string, dischargeIso: string | null, translated?: { warnings?: string[] }): string {
  const L = W[lang];
  const lines: string[] = [`*${hospital}*`, `*${L.title}*`];
  fields.medicines.slice(0, 12).forEach((m, i) => {
    lines.push("", `*${i + 1}. ${m.name}*`);
    const slots = doseSlots(m.frequency);
    const amount = familyAmount(m, lang);
    if (slots) {
      SLOTS.forEach((s, k) => lines.push(`${L.slots[s]}: ${slots[k] ? amount : L.none}`));
    } else if (doseCode(m.frequency).code === "SOS") {
      lines.push(`${L.sos}: ${amount}`);
    } else if (m.frequency) {
      lines.push(`${L.when}: ${m.frequency} (${amount})`);
    } else {
      lines.push(amount);
    }
    const extra = [food(m, lang), until(m, lang, dischargeIso)].filter(Boolean);
    if (extra.length) lines.push(`_${extra.join(", ")}_`);
  });
  const warnings = translated?.warnings ?? fields.warningSigns;
  if (warnings.length) lines.push("", `*${L.warn}:*`, ...warnings.slice(0, 6).map((w) => `- ${w}`));
  if (fields.followUpDate || fields.followUpWith) {
    const when = fields.followUpDate ? friendlyDate(fields.followUpDate, lang, true) : null;
    lines.push("", `*${L.visit}:*`, [when, fields.followUpWith].filter(Boolean).join(", "));
  }
  lines.push("", `*${L.emergency}*`);
  return lines.join("\n").slice(0, 4000);
}

/**
 * What the voice note SAYS: written to be spoken in the family's language
 * (not the text read aloud), grouped by time of day the way a nurse would
 * explain it: "सुबह: Paracetamol, 1 गोली, खाने के बाद; और ..."
 * Free-text parts (diagnosis note, warning signs) come in already translated.
 */
export function spokenPlan(fields: PlanFields, lang: Language, hospital: string, dischargeIso: string | null, translated?: { note?: string | null; warnings?: string[] }): string {
  const L = W[lang];
  const say = (m: Med) => familyAmount(m, lang).replace("½", L.half);
  const parts: string[] = [L.hello(hospital)];
  const note = translated?.note ?? fields.notes;
  if (note) parts.push(note.endsWith(".") || note.endsWith("।") ? note : `${note}.`);

  for (const [k, slot] of SLOTS.entries()) {
    const items = fields.medicines.filter((m) => doseSlots(m.frequency)?.[k]).map((m) => L.item(m.name, say(m), food(m, lang)));
    if (items.length) parts.push(`${L.takeAt(L.slots[slot])} ${items.join(`; ${L.and} `)}.`);
  }
  for (const m of fields.medicines) {
    if (doseSlots(m.frequency)) continue;
    if (doseCode(m.frequency).code === "SOS") parts.push(L.sosSpoken(`${m.name}, ${say(m)}`));
    else if (m.frequency) parts.push(L.otherSpoken(m.name, say(m), m.frequency));
  }
  const ends = [...new Set(fields.medicines.map((m) => courseEndIso(dischargeIso, m.days)).filter((x): x is string => Boolean(x)))].sort();
  if (ends.length === 1) parts.push(L.untilSpoken(friendlyDate(ends[0]!, lang)));
  else if (ends.length > 1) {
    for (const m of fields.medicines) {
      const end = courseEndIso(dischargeIso, m.days);
      if (end) parts.push(`${m.name}: ${L.untilSpoken(friendlyDate(end, lang))}`);
    }
  }
  const warnings = translated?.warnings ?? fields.warningSigns;
  if (warnings.length) parts.push(L.warnSpoken(warnings.slice(0, 6).join(`, `)));
  if (fields.followUpDate) parts.push(L.visitSpoken(friendlyDate(fields.followUpDate, lang, true), fields.followUpWith));
  parts.push(L.emergencySpoken);
  return parts.join(" ");
}

/** Medicines due at one time of day on `daySince` (1 = day after discharge), with amount and food. */
export function slotMedicines(fields: PlanFields, daySince: number, slot: Slot, lang: Language): { name: string; amount: string; food: string | null }[] {
  if (daySince < 1) return [];
  const k = SLOTS.indexOf(slot);
  return fields.medicines
    .filter((m) => (m.days === null || daySince <= m.days) && doseSlots(m.frequency)?.[k])
    .map((m) => ({ name: m.name, amount: familyAmount(m, lang), food: food(m, lang) }));
}

// ---------------------------------------------------------------------------
// Family asks about a medicine on WhatsApp ("Paracetamol kab leni hai?",
// "दवा कब लेनी है?"). The answer is built by code from the APPROVED plan only:
// the same lines as the medicine list, never new advice. A named medicine gets
// its own block; a general medicine question gets the whole list.
// ---------------------------------------------------------------------------

const MED_Q = /\b(dawa|dawai|dava|davai|goli|gol[iy]an|tablet|medicine|meds?|capsule|syrup)\b|दवा|दवाई|दवाइयाँ|दवाइयां|गोली|गोलियाँ|टैबलेट|மருந்து|மாத்திரை|ಔಷಧ|ಮಾತ್ರೆ/i;
const ASK = /\?|\b(kab|kaise|kitni|kitna|kaun|kya|which|when|how|what|time|samay|pehle|baad|before|after|till|until)\b|कब|कैसे|कितनी|कौन|क्या|पहले|बाद|तक|எப்போது|எப்படி|எத்தனை|ಯಾವಾಗ|ಹೇಗೆ|ಎಷ್ಟು/i;

/** Indexes of plan medicines named in the text (first word of the name, 4+ letters). */
export function namedMedicines(text: string, fields: PlanFields): number[] {
  const t = text.toLowerCase();
  return fields.medicines.flatMap((m, i) => {
    const word = m.name.toLowerCase().split(/[\s+(/,-]/)[0] ?? "";
    return word.length >= 4 && t.includes(word) ? [i] : [];
  });
}

/** Null unless this is a question about the plan's medicines. */
export function medicineQuestion(text: string, fields: PlanFields): number[] | null {
  if (!fields.medicines.length) return null;
  const named = namedMedicines(text, fields);
  if (named.length && (ASK.test(text) || MED_Q.test(text))) return named;
  if (MED_Q.test(text) && ASK.test(text)) return fields.medicines.map((_, i) => i);
  return null;
}

export function medicineAnswer(fields: PlanFields, lang: Language, dischargeIso: string | null, only: number[]): { text: string; spoken: string } {
  const L = W[lang];
  const say = (m: Med) => familyAmount(m, lang).replace("½", L.half);
  const lines: string[] = [];
  const spoken: string[] = [];
  for (const i of only.slice(0, 12)) {
    const m = fields.medicines[i];
    if (!m) continue;
    const slots = doseSlots(m.frequency);
    const amount = familyAmount(m, lang);
    lines.push(`*${m.name}*`);
    if (slots) {
      SLOTS.forEach((s, k) => lines.push(`${L.slots[s]}: ${slots[k] ? amount : L.none}`));
      const times = SLOTS.filter((_, k) => slots[k]).map((s) => L.slots[s]);
      spoken.push(`${m.name}: ${times.map((t) => `${t} ${say(m)}`).join(`, `)}${food(m, lang) ? `, ${food(m, lang)}` : ""}.`);
    } else if (doseCode(m.frequency).code === "SOS") {
      lines.push(`${L.sos}: ${amount}`);
      spoken.push(L.sosSpoken(`${m.name}, ${say(m)}`));
    } else if (m.frequency) {
      lines.push(`${L.when}: ${m.frequency} (${amount})`);
      spoken.push(L.otherSpoken(m.name, say(m), m.frequency));
    } else {
      lines.push(amount);
      spoken.push(`${m.name}, ${say(m)}.`);
    }
    const f = food(m, lang);
    const end = courseEndIso(dischargeIso, m.days);
    const extra = [f, end ? L.until(friendlyDate(end, lang)) : null].filter(Boolean);
    if (extra.length) lines.push(`_${extra.join(", ")}_`);
    if (end) spoken.push(L.untilSpoken(friendlyDate(end, lang)));
    lines.push("");
  }
  lines.push(`_${L.emergency}_`);
  return { text: lines.join("\n").trim(), spoken: spoken.join(" ") };
}
