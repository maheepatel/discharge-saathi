import type { Language } from "@/lib/config/constants";
import { chartWords, type Slot } from "@/lib/text/medicine-chart";

// Words for the per-time medicine reminders: one message at each dose time
// (morning, afternoon, night) listing only that time's tablets, with two
// buttons, "Taken" and "Not taken". Built by code, never by the model.
// Replies never give dosing advice: a missed dose is written to the record
// (patient page timeline and counts); it does not page staff (alert fatigue).
// ⚠️ Tamil and Kannada wording needs a native speaker's review before real use.

type Item = { name: string; amount: string; food: string | null };

const T: Record<Language, { head: (slot: string) => string; ask: string; taken: string; missed: string; thanks: string; noted: string; sms: (slot: string) => string; help: string; old: string }> = {
  "hi-IN": {
    head: (s) => `*${s} की दवा का समय*`,
    ask: "दवा लेने के बाद नीचे *ले ली* दबाएँ।",
    taken: "ले ली",
    missed: "नहीं ली",
    thanks: "बहुत अच्छा। हमने नोट कर लिया।",
    noted: "ठीक है, हमने आपके रिकॉर्ड में लिख लिया है, नर्स इसे देखेंगी। दवा के बारे में कोई सवाल हो तो अस्पताल को फ़ोन करें।",
    sms: (s) => `${s} की दवा`,
    help: "तकलीफ़ हो तो 108",
    old: "यह पुराना संदेश है। आज की दवा के संदेश का बटन दबाएँ।",
  },
  "ta-IN": {
    head: (s) => `*${s} மருந்து நேரம்*`,
    ask: "மருந்து சாப்பிட்டதும் கீழே *சாப்பிட்டேன்* அழுத்துங்கள்.",
    taken: "சாப்பிட்டேன்",
    missed: "சாப்பிடவில்லை",
    thanks: "மிக நல்லது. குறித்துக்கொண்டோம்.",
    noted: "சரி, உங்கள் பதிவில் குறித்துக்கொண்டோம், செவிலியர் இதைப் பார்ப்பார். மருந்து பற்றி சந்தேகம் இருந்தால் மருத்துவமனையை அழையுங்கள்.",
    sms: (s) => `${s} மருந்து`,
    help: "அவசரம் 108",
    old: "இது பழைய செய்தி. இன்றைய மருந்து செய்தியின் பொத்தானை அழுத்துங்கள்.",
  },
  "kn-IN": {
    head: (s) => `*${s} ಔಷಧಿ ಸಮಯ*`,
    ask: "ಔಷಧಿ ತೆಗೆದುಕೊಂಡ ನಂತರ ಕೆಳಗೆ *ತೆಗೆದುಕೊಂಡೆ* ಒತ್ತಿ.",
    taken: "ತೆಗೆದುಕೊಂಡೆ",
    missed: "ತೆಗೆದುಕೊಂಡಿಲ್ಲ",
    thanks: "ತುಂಬಾ ಒಳ್ಳೆಯದು. ನಾವು ಬರೆದುಕೊಂಡಿದ್ದೇವೆ.",
    noted: "ಸರಿ, ನಿಮ್ಮ ದಾಖಲೆಯಲ್ಲಿ ಬರೆದುಕೊಂಡಿದ್ದೇವೆ, ನರ್ಸ್ ಇದನ್ನು ನೋಡುತ್ತಾರೆ. ಔಷಧಿ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಇದ್ದರೆ ಆಸ್ಪತ್ರೆಗೆ ಕರೆ ಮಾಡಿ.",
    sms: (s) => `${s} ಔಷಧಿ`,
    help: "ತುರ್ತು 108",
    old: "ಇದು ಹಳೆಯ ಸಂದೇಶ. ಇಂದಿನ ಔಷಧಿ ಸಂದೇಶದ ಬಟನ್ ಒತ್ತಿ.",
  },
  "en-IN": {
    head: (s) => `*${s} medicines*`,
    ask: "After you take them, tap *Taken* below.",
    taken: "Taken",
    missed: "Not taken",
    thanks: "Well done. We have noted it.",
    noted: "Okay, we have written it in your record for the nurse to see. If you have a question about the medicine, call the hospital.",
    sms: (s) => `${s} medicines`,
    help: "Emergency 108",
    old: "This is an old message. Please tap the button on today's medicine message.",
  },
};

export type DoseAnswer = "taken" | "missed";

/** The WhatsApp reminder body for one time of day. */
export function doseReminderText(lang: Language, slot: Slot, items: Item[]): string {
  const L = T[lang];
  const lines = [L.head(chartWords(lang).slots[slot]), ""];
  items.forEach((m, i) => lines.push(`${i + 1}. ${m.name}: ${m.amount}${m.food ? ` (${m.food})` : ""}`));
  lines.push("", L.ask);
  return lines.join("\n");
}

/** Template variables ({{1}} time of day, {{2}} the tablets on one line). */
export function doseTemplateParams(lang: Language, slot: Slot, items: Item[]): [string, string] {
  return [chartWords(lang).slots[slot], items.map((m) => `${m.name} ${m.amount}${m.food ? ` (${m.food})` : ""}`).join(", ")];
}

/** "सुबह की दवा: Paracetamol 1 गोली, Pantoprazole 1 गोली. तकलीफ़ हो तो 108" */
export function doseReminderSms(lang: Language, slot: Slot, items: Item[]): string {
  const L = T[lang];
  return `${L.sms(chartWords(lang).slots[slot])}: ${items.map((m) => `${m.name} ${m.amount}`).join(", ")}. ${L.help}`.slice(0, 300);
}

export function doseButtons(lang: Language, reminderId: string): { id: string; title: string }[] {
  return [
    { id: `dose|${reminderId}|taken`, title: T[lang].taken },
    { id: `dose|${reminderId}|missed`, title: T[lang].missed },
  ];
}

/** "dose|<uuid>|taken" (button id or template payload) → parts, or null. */
export function parseDoseTap(text: string | undefined): { reminderId: string; answer: DoseAnswer } | null {
  const m = /^dose\|([0-9a-f-]{36})\|(taken|missed)$/i.exec((text ?? "").trim());
  return m ? { reminderId: m[1]!.toLowerCase(), answer: m[2]!.toLowerCase() as DoseAnswer } : null;
}

export function doseReply(lang: Language, answer: DoseAnswer | "old"): string {
  return answer === "taken" ? T[lang].thanks : answer === "missed" ? T[lang].noted : T[lang].old;
}

/** Which dose time an IST clock hour belongs to (scheduler may run a little late). */
export function slotForIstHour(hour: number): Slot {
  return hour < 11 ? "morning" : hour < 17 ? "afternoon" : "night";
}

/** "2026-12-12" and the hour in India now. */
export function istNow(now = Date.now()): { date: string; hour: number } {
  const ist = new Date(now + 5.5 * 3_600_000);
  return { date: ist.toISOString().slice(0, 10), hour: ist.getUTCHours() };
}
