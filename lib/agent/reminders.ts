import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { doseCode } from "@/lib/text/dose-code";
import { familyAmount } from "@/lib/text/patient-dose";

// Daily reminders built by code from the APPROVED plan (never by the model):
// 1) today's medicines while any course is still running,
// 2) the doctor visit, the day before and on the day.

const T: Record<Language, { meds: (d: number) => string; slots: [string, string, string]; tomorrow: string; today: string; bring: string }> = {
  "hi-IN": {
    meds: (d) => `💊 *आज की दवाइयाँ* · दिन ${d}`,
    slots: ["सुबह", "दोपहर", "रात"],
    tomorrow: "📅 *कल डॉक्टर से मिलना है*",
    today: "📅 *आज डॉक्टर से मिलना है*",
    bring: "यह पर्चा और दवाइयाँ साथ लाएँ।",
  },
  "ta-IN": {
    meds: (d) => `💊 *இன்றைய மருந்துகள்* · நாள் ${d}`,
    slots: ["காலை", "மதியம்", "இரவு"],
    tomorrow: "📅 *நாளை மருத்துவரைப் பார்க்க வேண்டும்*",
    today: "📅 *இன்று மருத்துவரைப் பார்க்க வேண்டும்*",
    bring: "இந்த சீட்டையும் மருந்துகளையும் கொண்டு வாருங்கள்.",
  },
  "kn-IN": {
    meds: (d) => `💊 *ಇಂದಿನ ಔಷಧಿಗಳು* · ದಿನ ${d}`,
    slots: ["ಬೆಳಿಗ್ಗೆ", "ಮಧ್ಯಾಹ್ನ", "ರಾತ್ರಿ"],
    tomorrow: "📅 *ನಾಳೆ ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಬೇಕು*",
    today: "📅 *ಇಂದು ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡಬೇಕು*",
    bring: "ಈ ಚೀಟಿ ಮತ್ತು ಔಷಧಿಗಳನ್ನು ತನ್ನಿ.",
  },
  "en-IN": {
    meds: (d) => `💊 *Today's medicines* · day ${d}`,
    slots: ["Morning", "Afternoon", "Night"],
    tomorrow: "📅 *Doctor visit tomorrow*",
    today: "📅 *Doctor visit today*",
    bring: "Bring this paper and your medicines.",
  },
};

const SLOT_ICON = ["🌅", "☀️", "🌙"] as const;

/** Medicines still running on `daySince` (days after discharge), grouped by time of day. Null if none. */
export function medicineReminder(fields: PlanFields, lang: Language, daySince: number): string | null {
  const active = fields.medicines.filter((m) => m.days === null || daySince <= m.days);
  if (!active.length || daySince < 1) return null;
  const L = T[lang];
  const slots: string[][] = [[], [], []];
  const other: string[] = [];
  for (const m of active) {
    const code = doseCode(m.frequency).code;
    // "Paracetamol — 1 tablet", not "Paracetamol 500 mg": how many, not the strength.
    const label = `${m.name} — ${familyAmount(m, lang)}`;
    const bits = code && /^[01]-[01]-[01]$/.test(code) ? code.split("-") : null;
    if (!bits) other.push(`• ${label}${code ? ` (${code})` : ""}`);
    else bits.forEach((b, i) => b === "1" && slots[i]!.push(`• ${label}`));
  }
  const lines = [L.meds(daySince)];
  slots.forEach((items, i) => items.length && lines.push("", `*${SLOT_ICON[i]} ${L.slots[i]}*`, ...items));
  if (other.length) lines.push("", ...other);
  return lines.join("\n");
}

/** Visit reminder the day before and on the day of the follow-up. Null otherwise. */
export function visitReminder(fields: PlanFields, lang: Language, todayIso: string): string | null {
  if (!fields.followUpDate) return null;
  const diff = Math.round((Date.parse(`${fields.followUpDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
  if (diff !== 0 && diff !== 1) return null;
  const L = T[lang];
  return [diff === 0 ? L.today : L.tomorrow, [fields.followUpDate, fields.followUpWith].filter(Boolean).join(" · "), L.bring].join("\n");
}

// ---- SMS versions (backup when WhatsApp can't deliver) ----
// Short, plain, native language, no emoji or formatting: an SMS in Hindi,
// Tamil or Kannada is Unicode (70 characters a part), so every word costs.

const SMS: Record<Language, { meds: string; visit: (when: string) => string; tomorrow: string; today: string; help: string }> = {
  "hi-IN": { meds: "आज की दवा", visit: (w) => `डॉक्टर से मिलना: ${w}`, tomorrow: "कल", today: "आज", help: "तकलीफ़ हो तो 108" },
  "ta-IN": { meds: "இன்றைய மருந்து", visit: (w) => `மருத்துவர் சந்திப்பு: ${w}`, tomorrow: "நாளை", today: "இன்று", help: "அவசரம் 108" },
  "kn-IN": { meds: "ಇಂದಿನ ಔಷಧಿ", visit: (w) => `ವೈದ್ಯರ ಭೇಟಿ: ${w}`, tomorrow: "ನಾಳೆ", today: "ಇಂದು", help: "ತುರ್ತು 108" },
  "en-IN": { meds: "Today's medicines", visit: (w) => `Doctor visit: ${w}`, tomorrow: "tomorrow", today: "today", help: "Emergency 108" },
};

/** "आज की दवा - सुबह: Paracetamol 1 गोली; रात: Paracetamol 1 गोली. तकलीफ़ हो तो 108" */
export function medicineSms(fields: PlanFields, lang: Language, daySince: number): string | null {
  const active = fields.medicines.filter((m) => m.days === null || daySince <= m.days);
  if (!active.length || daySince < 1) return null;
  const L = T[lang];
  const slots: string[][] = [[], [], []];
  const other: string[] = [];
  for (const m of active.slice(0, 8)) {
    const bits = doseCode(m.frequency).code?.match(/^([01])-([01])-([01])$/)?.slice(1);
    const item = `${m.name} ${familyAmount(m, lang)}`;
    if (!bits) other.push(item);
    else bits.forEach((b, i) => b === "1" && slots[i]!.push(item));
  }
  const parts = slots.map((items, i) => (items.length ? `${L.slots[i]}: ${items.join(", ")}` : null)).filter(Boolean);
  if (other.length) parts.push(other.join(", "));
  return `${SMS[lang].meds} - ${parts.join("; ")}. ${SMS[lang].help}`.slice(0, 300);
}

/** "डॉक्टर से मिलना: कल 2026-12-20, Dr Rao" */
export function visitSms(fields: PlanFields, lang: Language, todayIso: string): string | null {
  if (!visitReminder(fields, lang, todayIso) || !fields.followUpDate) return null;
  const diff = Math.round((Date.parse(`${fields.followUpDate}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
  const when = [diff === 0 ? SMS[lang].today : SMS[lang].tomorrow, fields.followUpDate, fields.followUpWith].filter(Boolean).join(" ");
  return SMS[lang].visit(when).slice(0, 200);
}
