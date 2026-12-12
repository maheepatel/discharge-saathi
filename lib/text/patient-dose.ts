import type { Language } from "@/lib/config/constants";
import { doseCode } from "@/lib/text/dose-code";

// Family-facing dose words. The approved plan keeps the strength ("500 mg")
// for the printed report and staff; a family needs HOW MANY to take and WHEN
// ("1 tablet · morning, night"). A strength in mg/g/mcg/IU means one tablet
// or capsule per time unless a count is written. Liquids, drops, puffs and
// insulin units ARE the amount to take, so they are shown as written.
// Pure: unit-tested in tests/unit/patient-dose.test.ts.

type Med = { name: string; dose: string | null; frequency: string | null; days?: number | null };

const WORDS: Record<
  Language,
  { tablet: (n: string) => string; slots: [string, string, string]; sos: string; before: string; after: string; days: (n: number) => string }
> = {
  "hi-IN": { tablet: (n) => `${n} गोली`, slots: ["सुबह", "दोपहर", "रात"], sos: "ज़रूरत हो तभी", before: "खाने से पहले", after: "खाने के बाद", days: (n) => `${n} दिन` },
  "ta-IN": { tablet: (n) => `${n} மாத்திரை`, slots: ["காலை", "மதியம்", "இரவு"], sos: "தேவைப்பட்டால் மட்டும்", before: "சாப்பாட்டுக்கு முன்", after: "சாப்பாட்டுக்குப் பின்", days: (n) => `${n} நாள்` },
  "kn-IN": { tablet: (n) => `${n} ಮಾತ್ರೆ`, slots: ["ಬೆಳಿಗ್ಗೆ", "ಮಧ್ಯಾಹ್ನ", "ರಾತ್ರಿ"], sos: "ಅಗತ್ಯವಿದ್ದಾಗ ಮಾತ್ರ", before: "ಊಟಕ್ಕೆ ಮೊದಲು", after: "ಊಟದ ನಂತರ", days: (n) => `${n} ದಿನ` },
  "en-IN": { tablet: (n) => `${n} ${n === "1" || n === "½" ? "tablet" : "tablets"}`, slots: ["Morning", "Afternoon", "Night"], sos: "Only when needed", before: "Before food", after: "After food", days: (n) => `${n} ${n === 1 ? "day" : "days"}` },
};

const SLOT_ICON = ["🌅", "☀️", "🌙"] as const;
const COUNT_WORDS: Record<string, string> = { one: "1", two: "2", three: "3", half: "½", "1/2": "½", "0.5": "½" };

/** "1 tablet", "2 tablets", "5 ml", "2 drops", "10 units": how much to take each time. */
export function familyAmount(m: Med, lang: Language): string {
  const text = `${m.dose ?? ""} ${m.frequency ?? ""}`.toLowerCase();
  if (/insulin/i.test(m.name) && m.dose) return m.dose.trim();
  const liquid = /(\d+(?:\.\d+)?)\s*(ml|millilit\w*)\b/.exec(text);
  if (liquid) return `${liquid[1]} ml`;
  const drops = /(\d+)\s*drops?\b/.exec(text);
  if (drops) return `${drops[1]} drop${drops[1] === "1" ? "" : "s"}`;
  const puffs = /(\d+)\s*puffs?\b/.exec(text);
  if (puffs) return `${puffs[1]} puff${puffs[1] === "1" ? "" : "s"}`;
  const count = /\b(\d+|one|two|three|half|1\/2|0\.5)\s*(tabs?|tablets?|caps?|capsules?|goli)\b/.exec(text);
  const n = count ? (COUNT_WORDS[count[1]!] ?? count[1]!) : "1";
  return WORDS[lang].tablet(n);
}

/** Which times of day, from the frequency code: indexes into morning / afternoon / night, or null. */
export function doseSlots(frequency: string | null): [boolean, boolean, boolean] | null {
  const code = doseCode(frequency).code;
  if (!code || !/^[01]-[01]-[01]$/.test(code)) return null;
  const [a, b, c] = code.split("-").map((x) => x === "1");
  return [Boolean(a), Boolean(b), Boolean(c)];
}

/** "🌅 Morning · 🌙 Night · After food · 5 days" (icons only when `icons`). */
export function familyWhen(m: Med, lang: Language, icons = true): string {
  const W = WORDS[lang];
  const parts: string[] = [];
  const slots = doseSlots(m.frequency);
  const { code, food } = doseCode(m.frequency);
  if (slots) slots.forEach((on, i) => on && parts.push(icons ? `${SLOT_ICON[i]} ${W.slots[i]}` : W.slots[i]!));
  else if (code === "SOS") parts.push(W.sos);
  else if (m.frequency) parts.push(m.frequency);
  if (food === "Before food") parts.push(W.before);
  if (food === "After food") parts.push(W.after);
  if (m.days) parts.push(W.days(m.days));
  return parts.join(" · ");
}

/** "🌅 ✅   ☀️ ➖   🌙 ✅": a tick grid anyone can read without reading words. Null without a time code. */
export function familyTimeGrid(m: Med): string | null {
  const slots = doseSlots(m.frequency);
  return slots ? slots.map((on, i) => `${SLOT_ICON[i]} ${on ? "✅" : "➖"}`).join("   ") : null;
}

/** The grid's key, once above the list: "🌅 सुबह · ☀️ दोपहर · 🌙 रात". */
export function timeLegend(lang: Language): string {
  return WORDS[lang].slots.map((s, i) => `${SLOT_ICON[i]} ${s}`).join(" · ");
}

/** Food, course length, or "only when needed": the words that go under the grid. */
export function familyExtras(m: Med, lang: Language): string {
  const W = WORDS[lang];
  const { code, food } = doseCode(m.frequency);
  const parts: string[] = [];
  if (!doseSlots(m.frequency)) parts.push(code === "SOS" ? W.sos : (m.frequency ?? ""));
  if (food === "Before food") parts.push(`🍽️ ${W.before}`);
  if (food === "After food") parts.push(`🍽️ ${W.after}`);
  if (m.days) parts.push(`📆 ${W.days(m.days)}`);
  return parts.filter(Boolean).join(" · ");
}

/** One medicine as a family reads it: "Paracetamol — 1 tablet" plus the when-line. */
export function familyMedicineLine(m: Med, lang: Language): { title: string; when: string } {
  return { title: `${m.name} — ${familyAmount(m, lang)}`, when: familyWhen(m, lang) };
}

/** English sentence for the spoken summary (translated afterwards): "Paracetamol, 1 tablet, morning and night, after food, for 5 days". */
export function familySpokenEnglish(m: Med): string {
  const W = WORDS["en-IN"];
  const slots = doseSlots(m.frequency);
  const { code, food } = doseCode(m.frequency);
  const names = slots ? W.slots.filter((_, i) => slots[i]).map((s) => s.toLowerCase()) : [];
  const when = slots
    ? names.length > 1
      ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
      : (names[0] ?? null)
    : code === "SOS"
      ? "only when needed"
      : (m.frequency ?? null);
  return [m.name, familyAmount(m, "en-IN"), when, food ? food.toLowerCase() : null, m.days ? `for ${W.days(m.days)}` : null]
    .filter(Boolean)
    .join(", ");
}
