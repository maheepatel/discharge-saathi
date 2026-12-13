import type { AnswerField, CheckinAnswers } from "@/lib/triage/types";

// Reading a check-in reply WITHOUT the AI (doctor feedback: the agent must
// still work when the model is slow, down or out of quota). Pure, tested.
//  * "no fever, no pus, pain 3" / "बुखार नहीं है, दर्द 2" → keyword + negation
//  * "1 no 2 no 3 yes" / "नहीं, नहीं, हाँ" → answers in the order asked
// The AI's reading, when there is one, always wins; this only fills gaps.

const KEYWORDS: Record<AnswerField, RegExp> = {
  fever: /fever|temperature|bukh?a+r|tap|बुखार|ज्वर|காய்ச்சல்|ಜ್ವರ/i,
  woundDischarge: /pus|discharge|fluid|wet|leak|paani|mavaad|मवाद|पानी|சீழ்|நீர்|ಕೀವು|ನೀರು/i,
  woundRedness: /red|swell|laal|soojan|लाल|सूजन|சிவப்பு|வீக்கம்|ಕೆಂಪು|ಊತ/i,
  bleeding: /bleed|blood|khoon|खून|रक्त|இரத்த|ರಕ್ತ/i,
  pain: /pain|dard|दर्द|வலி|ನೋವು/i,
  medicinesTaken: /medicine|tablet|dawa|dawai|goli|दवा|दवाई|गोली|மருந்து|ಔಷಧ|ಮಾತ್ರೆ/i,
  gumBleeding: /gum|nose|masood|naak|मसूड़|नाक|ஈறு|மூக்கு|ವಸಡು|ಮೂಗು/i,
  vomiting: /vomit|ulti|उल्टी|வாந்தி|ವಾಂತಿ/i,
  abdominalPain: /stomach|belly|abdom|pet|पेट|வயிறு|ಹೊಟ್ಟೆ/i,
  drowsy: /drows|sleepy|confus|sust|behosh|सुस्त|बेहोश|உலைச்சல்|சோர்வு|ಮಂಪರು/i,
  breathless: /breath|saa?ns|सांस|साँस|மூச்சு|ಉಸಿರ/i,
  numbness: /numb|tingl|sunn|सुन्न|மரத்து|ಜೋಮು/i,
  swelling: /swell|soojan|सूजन|வீக்கம்|ಊತ/i,
  babyMovementReduced: /baby|movement|bachch|hal ?chal|बच्च|हलचल|குழந்தை|ಮಗು/i,
  vaginalBleeding: /vagin|yoni|योनि|பிறப்புறுப்பு|ಯೋನಿ/i,
  headacheVision: /headache|vision|blur|sir ?dard|सिरदर्द|धुंधला|தலைவலி|பார்வை|ತಲೆನೋವು|ದೃಷ್ಟಿ/i,
  cough: /cough|cold|khaa?ns|zukaam|खांसी|खाँसी|ज़ुकाम|जुकाम|இருமல்|சளி|ಕೆಮ್ಮು|ನೆಗಡಿ/i,
  chestPain: /chest|seena|seene|सीन|छाती|நெஞ்சு|ಎದೆ/i,
  lowSugar: /sweat|shak|dizz|faint|low sugar|pasina|chakkar|पसीना|चक्कर|काँप|வியர்வை|தலைசுற்ற|ಬೆವರು|ತಲೆಸುತ್ತು/i,
  highSugar: /high sugar|sugar (is )?(above|over|more)|thirst|pyaas|प्यास|शुगर (ज़्यादा|ज्यादा|बढ़)|தாகம்|ಬಾಯಾರಿಕೆ/i,
  looseMotions: /loose|motion|diarrh|dast|दस्त|வயிற்றுப்போக்கு|ಅತಿಸಾರ|ಭೇದಿ/i,
  lessUrine: /urine|pee|peshab|dry mouth|पेशाब|सूखा|சிறுநீர்|ಮೂತ್ರ/i,
};

const NO = /\b(no|not|nope|nahi+n?|nahin|na|never|none|bilkul nahi)\b|नहीं|ना\b|नही|इल्लை|இல்லை|வரவில்லை|ಇಲ್ಲ|ಆಗಿಲ್ಲ|illa|illai/i;
const YES = /\b(yes|yeah|haa?n|ha|ji|haan ji|present|little|thoda|bahut)\b|हाँ|हां|जी|थोड़ा|बहुत|ஆம்|ஆமாம்|இருக்கு|ಹೌದು|ಇದೆ/i;
// Taking the medicines: "no" is the warning answer; "missed / forgot" means not taken.
const MISSED = /miss|forgot|bhool|nahi (le|li)|छूट|भूल/i;

const clauses = (t: string) =>
  t
    .split(/[.,;\n!?।]|\band\b|\bpar\b|\baur\b|और|\s(?=\d\s*[).:-]?\s)/i)
    .map((s) => s.trim())
    .filter(Boolean);

function polarity(s: string): boolean | undefined {
  if (NO.test(s)) return false;
  if (YES.test(s)) return true;
  return undefined;
}

function painIn(s: string): number | undefined {
  const m = /(\d{1,2})(?:\s*(?:\/|out of|by|में से)\s*10)?/.exec(s);
  if (!m) return /no pain|dard nahi|दर्द नहीं|வலி இல்லை|ನೋವು ಇಲ್ಲ/i.test(s) ? 0 : undefined;
  const n = Number(m[1]);
  return n >= 0 && n <= 10 ? n : undefined;
}

export function ruleAnswers(text: string, asked: readonly AnswerField[]): CheckinAnswers {
  const out: CheckinAnswers = {};
  const parts = clauses(text);
  // 1) keyword clauses
  for (const field of asked) {
    for (const c of parts) {
      if (!KEYWORDS[field].test(c)) continue;
      if (field === "pain") {
        const n = painIn(c);
        if (n !== undefined) out.pain = n;
      } else if (field === "medicinesTaken") {
        out.medicinesTaken = MISSED.test(c) ? false : (polarity(c) ?? true);
      } else {
        const p = polarity(c);
        // "fever hai" / "बुखार है" with no yes/no word = yes; anything negated = no.
        const v = p !== undefined ? p : /\b(hai|he|is|has|there)\b|है|இருக்கு|ಇದೆ/i.test(c) ? true : undefined;
        if (v !== undefined) out[field] = v;
      }
      break;
    }
  }
  // 2) answers in order ("1 no 2 no 3 yes", "नहीं नहीं हाँ") for anything still missing
  const missing = asked.filter((f) => out[f] === undefined);
  if (missing.length) {
    const numbered = [...text.matchAll(/(?:^|\s)([1-4])\s*[).:-]?\s*([^\d]+?)(?=\s[1-4]\s*[).:-]?\s|$)/g)].map((m) => ({ i: Number(m[1]) - 1, s: m[2]! }));
    const ordered = numbered.length >= 2 ? numbered : clauses(text).map((s, i) => ({ i, s }));
    if (ordered.length === asked.length || numbered.length >= 2) {
      for (const { i, s } of ordered) {
        const field = asked[i];
        if (!field || out[field] !== undefined) continue;
        if (field === "pain") {
          const n = painIn(s);
          if (n !== undefined) out.pain = n;
        } else {
          const p = polarity(s);
          if (p !== undefined) out[field] = field === "medicinesTaken" && MISSED.test(s) ? false : p;
        }
      }
    }
  }
  return out;
}

/** "Ask me the questions" / "सवाल पूछो" / "check-in": start the 3 questions now. */
export function wantsQuestions(text: string): boolean {
  return /\b(ask|send|start)\b.{0,12}\b(questions?|check-?in)\b|^\s*(questions?|check-?in|checkup|sawal|sawaal)\s*[.!?]*\s*$|sawa+l (pucho|poochho|bhejo|karo)|सवाल|प्रश्न|கேள்வி|ಪ್ರಶ್ನೆ/i.test(text);
}

/** "Reminder" / "dawai ka reminder" / "abhi kaun si dawai": this time of day's tablets now. */
export function wantsReminder(text: string): boolean {
  return /^\s*(reminders?|dose|tablets? now|medicine reminder)\s*[.!?]*\s*$|\breminder\b|(dawa|dawai|goli|दवा|दवाई|गोली).{0,15}(reminder|याद)|अभी कौन सी दवा|abhi kaun ?si (dawa|dawai|goli)/i.test(text);
}

/** Which answers are the worrying side (for the "what we heard" recap). */
export function isWorrying(field: AnswerField, value: boolean | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (field === "pain") return typeof value === "number" && value >= 7;
  if (field === "medicinesTaken") return value === false;
  return value === true;
}
