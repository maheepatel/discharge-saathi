import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { doseSlots, familyAmount } from "@/lib/text/patient-dose";

// Teach-back: right after the spoken summary, the family answers 2-3 yes/no
// questions built BY CODE from the approved plan ("Is Paracetamol taken at
// night?"). A wrong answer gets the correct fact at once, and the nurse gets
// an amber "re-explain" flag before the family leaves the ward.
//
// Why: in a 546-patient Indian study only 3% of patients had all key discharge
// information explained and 25% understood it (Humphries et al., PLoS One 2020).
// Teach-back is the standard fix nobody has time for; this takes a minute.
// Pure and unit-tested; the model never writes or marks a question.

export type TeachQuestion = { id: string; truth: boolean; ask: string; fact: string };
export type TeachState = { questions: TeachQuestion[]; index: number; wrong: string[]; reasked: boolean; startedAt: number; done: boolean };

const SLOT: Record<Language, [string, string, string]> = {
  "hi-IN": ["सुबह", "दोपहर", "रात"],
  "ta-IN": ["காலை", "மதியம்", "இரவு"],
  "kn-IN": ["ಬೆಳಿಗ್ಗೆ", "ಮಧ್ಯಾಹ್ನ", "ರಾತ್ರಿ"],
  "en-IN": ["morning", "afternoon", "night"],
};

type Pack = {
  intro: string;
  options: string;
  medAsk: (name: string, slot: string) => string;
  medYes: (name: string, slot: string) => string;
  medNo: (name: string, slot: string) => string;
  countAsk: (name: string, amount: string) => string;
  countFact: (name: string, amount: string) => string;
  dangerAsk: string;
  dangerFact: string;
  visitAsk: (date: string) => string;
  visitFact: (date: string) => string;
  right: string;
  wrongPrefix: string;
  unclear: string;
  allRight: string;
  someWrong: string;
};

const P: Record<Language, Pack> = {
  "hi-IN": {
    intro: "🧠 *चलिए देखें, सब समझ आया?*\nहर सवाल का जवाब दें (बोलकर भी)।",
    options: "1️⃣ *हाँ*   2️⃣ *नहीं*",
    medAsk: (n, s) => `क्या *${n}* ${s} को लेनी है?`,
    medYes: (n, s) => `*${n}* ${s} को लेनी है।`,
    medNo: (n, s) => `*${n}* ${s} को *नहीं* लेनी है।`,
    countAsk: (n, a) => `क्या *${n}* एक बार में *${a}* लेनी है?`,
    countFact: (n, a) => `*${n}* एक बार में *${a}* लेनी है।`,
    dangerAsk: "अगर *साँस में तकलीफ़ या बहुत खून* आए, तो क्या *अगली जाँच तक रुकना* है?",
    dangerFact: "ऐसा हो तो *रुकना नहीं है*: तुरंत *108* पर कॉल करें या अस्पताल आएँ।",
    visitAsk: (d) => `क्या अगली जाँच *${d}* को है?`,
    visitFact: (d) => `अगली जाँच *${d}* को है।`,
    right: "✅ सही!",
    wrongPrefix: "❌ ध्यान दें:",
    unclear: "समझ नहीं आया। कृपया *1 (हाँ)* या *2 (नहीं)* भेजें।",
    allRight: "🎉 *सब सही!* आप घर पर अच्छे से देखभाल कर पाएँगे।",
    someWrong: "👩‍⚕️ कुछ बातें नर्स आपको *जाने से पहले दोबारा समझाएँगी*।",
  },
  "ta-IN": {
    intro: "🧠 *எல்லாம் புரிந்ததா என்று பார்ப்போம்*\nஒவ்வொரு கேள்விக்கும் பதில் சொல்லுங்கள் (குரலிலும்).",
    options: "1️⃣ *ஆம்*   2️⃣ *இல்லை*",
    medAsk: (n, s) => `*${n}* ${s} எடுக்க வேண்டுமா?`,
    medYes: (n, s) => `*${n}* ${s} எடுக்க வேண்டும்.`,
    medNo: (n, s) => `*${n}* ${s} எடுக்க *வேண்டாம்*.`,
    countAsk: (n, a) => `*${n}* ஒரு முறைக்கு *${a}* எடுக்க வேண்டுமா?`,
    countFact: (n, a) => `*${n}* ஒரு முறைக்கு *${a}*.`,
    dangerAsk: "*மூச்சுத் திணறல் அல்லது அதிக இரத்தம்* வந்தால், *அடுத்த பரிசோதனை வரை காத்திருக்க* வேண்டுமா?",
    dangerFact: "அப்படி நடந்தால் *காத்திருக்க வேண்டாம்*: உடனே *108* அழையுங்கள் அல்லது மருத்துவமனைக்கு வாருங்கள்.",
    visitAsk: (d) => `அடுத்த பரிசோதனை *${d}* அன்றா?`,
    visitFact: (d) => `அடுத்த பரிசோதனை *${d}* அன்று.`,
    right: "✅ சரி!",
    wrongPrefix: "❌ கவனிக்கவும்:",
    unclear: "புரியவில்லை. *1 (ஆம்)* அல்லது *2 (இல்லை)* அனுப்புங்கள்.",
    allRight: "🎉 *எல்லாம் சரி!* வீட்டில் நன்றாகப் பார்த்துக்கொள்வீர்கள்.",
    someWrong: "👩‍⚕️ சில விஷயங்களை செவிலியர் *நீங்கள் கிளம்பும் முன் மீண்டும் விளக்குவார்*.",
  },
  "kn-IN": {
    intro: "🧠 *ಎಲ್ಲಾ ಅರ್ಥವಾಯಿತೇ ನೋಡೋಣ*\nಪ್ರತಿ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ (ಧ್ವನಿಯಲ್ಲೂ).",
    options: "1️⃣ *ಹೌದು*   2️⃣ *ಇಲ್ಲ*",
    medAsk: (n, s) => `*${n}* ${s} ತೆಗೆದುಕೊಳ್ಳಬೇಕೇ?`,
    medYes: (n, s) => `*${n}* ${s} ತೆಗೆದುಕೊಳ್ಳಬೇಕು.`,
    medNo: (n, s) => `*${n}* ${s} ತೆಗೆದುಕೊಳ್ಳಬೇಕಾಗಿಲ್ಲ.`,
    countAsk: (n, a) => `*${n}* ಒಂದು ಬಾರಿಗೆ *${a}* ತೆಗೆದುಕೊಳ್ಳಬೇಕೇ?`,
    countFact: (n, a) => `*${n}* ಒಂದು ಬಾರಿಗೆ *${a}*.`,
    dangerAsk: "*ಉಸಿರಾಟದ ತೊಂದರೆ ಅಥವಾ ಹೆಚ್ಚು ರಕ್ತ* ಬಂದರೆ, *ಮುಂದಿನ ತಪಾಸಣೆಯವರೆಗೆ ಕಾಯಬೇಕೇ*?",
    dangerFact: "ಹಾಗಾದರೆ *ಕಾಯಬೇಡಿ*: ತಕ್ಷಣ *108* ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಆಸ್ಪತ್ರೆಗೆ ಬನ್ನಿ.",
    visitAsk: (d) => `ಮುಂದಿನ ತಪಾಸಣೆ *${d}* ರಂದು ಇದೆಯೇ?`,
    visitFact: (d) => `ಮುಂದಿನ ತಪಾಸಣೆ *${d}* ರಂದು.`,
    right: "✅ ಸರಿ!",
    wrongPrefix: "❌ ಗಮನಿಸಿ:",
    unclear: "ಅರ್ಥವಾಗಲಿಲ್ಲ. *1 (ಹೌದು)* ಅಥವಾ *2 (ಇಲ್ಲ)* ಕಳುಹಿಸಿ.",
    allRight: "🎉 *ಎಲ್ಲಾ ಸರಿ!* ಮನೆಯಲ್ಲಿ ಚೆನ್ನಾಗಿ ನೋಡಿಕೊಳ್ಳುತ್ತೀರಿ.",
    someWrong: "👩‍⚕️ ಕೆಲವು ವಿಷಯಗಳನ್ನು ನರ್ಸ್ *ನೀವು ಹೊರಡುವ ಮೊದಲು ಮತ್ತೆ ವಿವರಿಸುತ್ತಾರೆ*.",
  },
  "en-IN": {
    intro: "🧠 *Let's check it all made sense*\nAnswer each question (a voice note is fine).",
    options: "1️⃣ *Yes*   2️⃣ *No*",
    medAsk: (n, s) => `Is *${n}* taken in the *${s}*?`,
    medYes: (n, s) => `*${n}* is taken in the ${s}.`,
    medNo: (n, s) => `*${n}* is *not* taken in the ${s}.`,
    countAsk: (n, a) => `Is *${n}* taken as *${a}* each time?`,
    countFact: (n, a) => `*${n}*: *${a}* each time.`,
    dangerAsk: "If there is *trouble breathing or heavy bleeding*, should you *wait for the next visit*?",
    dangerFact: "*Don't wait*: call *108* or come to the hospital at once.",
    visitAsk: (d) => `Is your next check-up on *${d}*?`,
    visitFact: (d) => `Your next check-up is on *${d}*.`,
    right: "✅ Correct!",
    wrongPrefix: "❌ Please note:",
    unclear: "Sorry, I didn't get that. Please send *1 (yes)* or *2 (no)*.",
    allRight: "🎉 *All correct!* You're ready to care at home.",
    someWrong: "👩‍⚕️ The nurse will *explain a few things again before you leave*.",
  },
};

/** 2-3 questions from the approved plan. Never empty: the danger-sign question is always asked. */
export function buildTeachQuestions(fields: PlanFields, lang: Language): TeachQuestion[] {
  const L = P[lang];
  const qs: TeachQuestion[] = [];
  // Q1 timing: the first medicine with a time code. Ask a slot it is NOT taken
  // in when there is one (answer "no"), so not every answer is "yes".
  const timed = fields.medicines.find((m) => doseSlots(m.frequency));
  if (timed) {
    const slots = doseSlots(timed.frequency)!;
    const i = slots.indexOf(false) >= 0 ? slots.indexOf(false) : slots.lastIndexOf(true);
    const truth = slots[i]!;
    const slot = SLOT[lang][i]!;
    qs.push({ id: "med_time", truth, ask: L.medAsk(timed.name, slot), fact: truth ? L.medYes(timed.name, slot) : L.medNo(timed.name, slot) });
  }
  // Q2 the danger rule: never wait for the next visit (answer "no").
  qs.push({ id: "danger", truth: false, ask: L.dangerAsk, fact: L.dangerFact });
  // Q3 the follow-up date, or how many tablets of another medicine (answer "yes").
  if (fields.followUpDate) {
    qs.push({ id: "visit", truth: true, ask: L.visitAsk(fields.followUpDate), fact: L.visitFact(fields.followUpDate) });
  } else {
    const other = fields.medicines.find((m) => m !== timed) ?? timed;
    if (other) {
      const amount = familyAmount(other, lang);
      qs.push({ id: "med_count", truth: true, ask: L.countAsk(other.name, amount), fact: L.countFact(other.name, amount) });
    }
  }
  return qs;
}

const YES = /^(1|1️⃣|yes|y|ha+n?|haa?n|ji|ji ha+n|हाँ|हां|हा|जी|जी हाँ|ஆம்|ஆமா|ஆமாம்|ಹೌದು|houdu|haudu|aam|aamaa?)$/i;
const NO = /^(2|2️⃣|no|n|nahi+n?|nahin|nai|na|नहीं|नही|ना|இல்லை|illai|ಇಲ್ಲ|illa)$/i;

/** "1", "haan", "हाँ", "ஆம்" → true; "2", "nahin", "இல்லை" → false; anything else → null. */
export function parseYesNo(text: string): boolean | null {
  const t = text.trim().toLowerCase().replace(/[.!,।?]+/gu, "").replace(/\s+/g, " ");
  if (YES.test(t)) return true;
  if (NO.test(t)) return false;
  return null;
}

export function startTeach(fields: PlanFields, lang: Language, now: number): { state: TeachState; message: string } {
  const questions = buildTeachQuestions(fields, lang);
  const state: TeachState = { questions, index: 0, wrong: [], reasked: false, startedAt: now, done: false };
  return { state, message: `${P[lang].intro}\n\n${askText(state, lang)}` };
}

function askText(state: TeachState, lang: Language): string {
  const q = state.questions[state.index]!;
  return `*${state.index + 1}/${state.questions.length}* ${q.ask}\n${P[lang].options}`;
}

export type TeachStep = { state: TeachState; message: string; finished: boolean };

/** One family answer → feedback + the next question, or the end. */
export function answerTeach(state: TeachState, text: string, lang: Language): TeachStep {
  const L = P[lang];
  const q = state.questions[state.index];
  if (!q || state.done) return { state: { ...state, done: true }, message: "", finished: true };
  const said = parseYesNo(text);
  if (said === null && !state.reasked) {
    return { state: { ...state, reasked: true }, message: `${L.unclear}\n\n${askText(state, lang)}`, finished: false };
  }
  const correct = said === q.truth;
  const feedback = correct ? L.right : `${L.wrongPrefix} ${q.fact}`;
  const next: TeachState = {
    ...state,
    index: state.index + 1,
    reasked: false,
    // Unclear twice counts as not understood: the nurse re-explains it.
    wrong: correct ? state.wrong : [...state.wrong, q.id],
  };
  if (next.index >= next.questions.length) {
    const end = next.wrong.length ? L.someWrong : L.allRight;
    return { state: { ...next, done: true }, message: `${feedback}\n\n${end}`, finished: true };
  }
  return { state: next, message: `${feedback}\n\n${askText(next, lang)}`, finished: false };
}

/** For the nurse's flag, in English: which facts the family got wrong. */
export function teachReasons(state: TeachState): string[] {
  const label: Record<string, string> = {
    med_time: "Medicine timing",
    danger: "What to do in a danger sign (wait vs call 108)",
    visit: "Next check-up date",
    med_count: "How many tablets to take",
  };
  return state.wrong.map((id) => `Teach-back wrong: ${label[id] ?? id}`);
}
