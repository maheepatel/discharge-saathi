import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { parseRulebook } from "@/lib/triage/rules-engine";
import type { AnswerField, CheckinAnswers, Level, Rulebook } from "@/lib/triage/types";
import { isWorrying } from "@/lib/agent/answer-rules";
import cSection from "@/content/rules/c-section.json";
import surgery from "@/content/rules/surgery.json";
import dengue from "@/content/rules/dengue.json";
import fever from "@/content/rules/fever.json";
import fracture from "@/content/rules/fracture.json";
import pregnancy from "@/content/rules/pregnancy.json";
import general from "@/content/rules/general.json";
import respiratory from "@/content/rules/respiratory.json";
import heart from "@/content/rules/heart.json";
import diabetes from "@/content/rules/diabetes.json";
import gastro from "@/content/rules/gastro.json";

// Which follow-up a patient gets, decided by CODE from the approved plan's own
// words (never by the model). Each care type has its own signed rulebook and
// its own check-in questions, in the family's language.

export const CARE_TYPES = ["c-section", "surgery", "fracture", "dengue", "fever", "respiratory", "pregnancy", "heart", "diabetes", "gastro", "general"] as const;
export type CareType = (typeof CARE_TYPES)[number];

export const RULEBOOKS: Record<CareType, Rulebook> = {
  "c-section": parseRulebook(cSection),
  surgery: parseRulebook(surgery),
  fracture: parseRulebook(fracture),
  dengue: parseRulebook(dengue),
  fever: parseRulebook(fever),
  respiratory: parseRulebook(respiratory),
  pregnancy: parseRulebook(pregnancy),
  heart: parseRulebook(heart),
  diabetes: parseRulebook(diabetes),
  gastro: parseRulebook(gastro),
  general: parseRulebook(general),
};

export const CARE_LABEL: Record<CareType, string> = {
  "c-section": "C-section recovery",
  surgery: "After surgery",
  fracture: "Fracture / bone surgery",
  dengue: "Dengue",
  fever: "Fever / malaria / typhoid",
  respiratory: "Cough, cold, chest infection",
  pregnancy: "Pregnancy care",
  heart: "Heart / blood pressure",
  diabetes: "Diabetes (sugar)",
  gastro: "Loose motions / stomach infection",
  general: "General illness",
};

// Order matters: specific conditions first, broad ones last.
const MATCHERS: Array<[CareType, RegExp]> = [
  ["dengue", /\bdengue\b|platelet|डेंगू|டெங்கு|ಡೆಂಗ್ಯೂ/i],
  ["pregnancy", /pregnan|antenatal|\banc\b|gestation|\bweeks? (pregnant|gestation)|fo?etal|baby('s)? movement|trimester|गर्भ|கர்ப்ப|ಗರ್ಭ/i],
  ["fracture", /fracture|\borif\b|plaster|\bcast\b|ortho|femur|tibia|fibula|humerus|radius|\bk-?wire|nailing|crutch|walker|हड्डी|எலும்பு|ಮೂಳೆ/i],
  ["surgery", /surger|ectomy|laparoscop|operat|incision|sutur|stitch|\bwound\b|hernia|appendic|ऑपरेशन|टांक|அறுவை|தையல்|ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ|ಹೊಲಿಗೆ/i],
  ["heart", /heart|cardiac|angina|myocard|\b(mi|stemi|nstemi|acs|ccf|chf)\b|angioplasty|\bptca\b|stent|hypertens|\bhtn\b|\bbp\b|blood pressure|दिल|हृदय|இதய|ಹೃದಯ/i],
  ["gastro", /diarrh|loose motion|gastroenter|\bage\b|dysentery|cholera|dehydrat|\bors\b|food poisoning|दस्त|पेचिश|வயிற்றுப்போக்கு|ಅತಿಸಾರ/i],
  // Cough or cold (with or without viral fever): ask fever, cough and breathing.
  ["respiratory", /\bcough|\bcold\b|sore throat|throat infection|pharyngitis|tonsil|\burti\b|\blrti\b|bronchit|pneumonia|chest infection|sinusit|\bflu\b|influenza|खांसी|खाँसी|सर्दी|जुकाम|இருமல்|சளி|ಕೆಮ್ಮು|ನೆಗಡಿ/i],
  ["diabetes", /diabet|\bdka\b|hypoglyc|hyperglyc|insulin|metformin|glimepiride|gliclazide|sitagliptin|sugar (patient|level|control)|मधुमेह|शुगर|சர்க்கரை|ಸಕ್ಕರೆ/i],
  ["fever", /malaria|artesunate|artemether|lumefantrine|chloroquine|primaquine|typhoid|enteric|viral fever|मलेरिया|टाइफाइड|மலேரியா|ಮಲೇರಿಯಾ/i],
];

/** The care type for a patient: C-section by procedure, otherwise from the plan's words. */
export function careTypeOf(procedure: string, fields: PlanFields | null, rawText?: string | null): CareType {
  if (procedure === "c-section") return "c-section";
  const words = [
    rawText ?? "",
    fields?.notes ?? "",
    ...(fields?.warningSigns ?? []),
    ...(fields?.woundCare ?? []),
    ...(fields?.activity ?? []),
    ...(fields?.conditions ?? []),
    ...(fields?.medicines ?? []).map((m) => m.name),
    fields?.followUpWith ?? "",
  ].join(" ");
  for (const [type, re] of MATCHERS) if (re.test(words)) return type;
  return "general";
}

// ---- check-in questions, one per answer field, in 4 languages ----
// ⚠️ Tamil and Kannada wording needs a native speaker's review before real use.
const YN: Record<Language, string> = { "hi-IN": "हाँ / नहीं", "ta-IN": "ஆம் / இல்லை", "kn-IN": "ಹೌದು / ಇಲ್ಲ", "en-IN": "Yes / No" };
const Q: Record<AnswerField, Record<Language, string>> = {
  fever: { "hi-IN": "क्या *बुखार* है?", "ta-IN": "*காய்ச்சல்* இருக்கிறதா?", "kn-IN": "*ಜ್ವರ* ಇದೆಯೇ?", "en-IN": "Any *fever*?" },
  woundDischarge: { "hi-IN": "क्या *टांकों/घाव से पानी या मवाद* आ रहा है?", "ta-IN": "*தையல்/காயத்தில் நீர் அல்லது சீழ்* வருகிறதா?", "kn-IN": "*ಹೊಲಿಗೆ/ಗಾಯದಿಂದ ನೀರು ಅಥವಾ ಕೀವು* ಬರುತ್ತಿದೆಯೇ?", "en-IN": "Any *fluid or pus from the stitches or wound*?" },
  woundRedness: { "hi-IN": "घाव के आसपास *लालिमा या सूजन*?", "ta-IN": "காயத்தைச் சுற்றி *சிவப்பு அல்லது வீக்கம்*?", "kn-IN": "ಗಾಯದ ಸುತ್ತ *ಕೆಂಪು ಅಥವಾ ಊತ*?", "en-IN": "Any *redness or swelling* around the wound?" },
  bleeding: { "hi-IN": "क्या कहीं से *खून* आ रहा है?", "ta-IN": "எங்காவது *இரத்தம்* வருகிறதா?", "kn-IN": "ಎಲ್ಲಾದರೂ *ರಕ್ತ* ಬರುತ್ತಿದೆಯೇ?", "en-IN": "Any *bleeding*?" },
  pain: { "hi-IN": "*दर्द* कितना है? *0* से *10*", "ta-IN": "*வலி* எவ்வளவு? *0* முதல் *10*", "kn-IN": "*ನೋವು* ಎಷ್ಟು? *0* ರಿಂದ *10*", "en-IN": "How much *pain*? *0* to *10*" },
  medicinesTaken: { "hi-IN": "क्या *दवाइयाँ समय पर* ले रहे हैं?", "ta-IN": "*மருந்துகளை நேரத்துக்கு* எடுக்கிறீர்களா?", "kn-IN": "*ಔಷಧಿಗಳನ್ನು ಸಮಯಕ್ಕೆ* ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೀರಾ?", "en-IN": "Taking the *medicines on time*?" },
  gumBleeding: { "hi-IN": "क्या *मसूड़ों या नाक से खून* आ रहा है?", "ta-IN": "*ஈறு அல்லது மூக்கில் இரத்தம்* வருகிறதா?", "kn-IN": "*ವಸಡು ಅಥವಾ ಮೂಗಿನಿಂದ ರಕ್ತ* ಬರುತ್ತಿದೆಯೇ?", "en-IN": "Any *bleeding from the gums or nose*?" },
  vomiting: { "hi-IN": "क्या *बार-बार उल्टी* हो रही है?", "ta-IN": "*திரும்பத் திரும்ப வாந்தி* வருகிறதா?", "kn-IN": "*ಮತ್ತೆ ಮತ್ತೆ ವಾಂತಿ* ಆಗುತ್ತಿದೆಯೇ?", "en-IN": "*Vomiting again and again*?" },
  abdominalPain: { "hi-IN": "क्या *पेट में तेज़ दर्द* है?", "ta-IN": "*வயிற்றில் கடுமையான வலி* இருக்கிறதா?", "kn-IN": "*ಹೊಟ್ಟೆಯಲ್ಲಿ ತೀವ್ರ ನೋವು* ಇದೆಯೇ?", "en-IN": "Any *severe stomach pain*?" },
  drowsy: { "hi-IN": "क्या *बहुत सुस्ती या उलझन* है?", "ta-IN": "*மிகுந்த சோர்வு அல்லது குழப்பம்* இருக்கிறதா?", "kn-IN": "*ತುಂಬಾ ಮಂಪರು ಅಥವಾ ಗೊಂದಲ* ಇದೆಯೇ?", "en-IN": "*Very drowsy or confused*?" },
  breathless: { "hi-IN": "क्या *साँस लेने में तकलीफ़* है?", "ta-IN": "*மூச்சு விடுவதில் சிரமம்* இருக்கிறதா?", "kn-IN": "*ಉಸಿರಾಟದ ತೊಂದರೆ* ಇದೆಯೇ?", "en-IN": "Any *trouble breathing*?" },
  numbness: { "hi-IN": "क्या *सुन्नपन, या उंगलियाँ ठंडी/नीली* हैं?", "ta-IN": "*மரத்துப்போதல், அல்லது விரல்கள் குளிர்ந்து/நீலமாக* உள்ளதா?", "kn-IN": "*ಜೋಮು, ಅಥವಾ ಬೆರಳುಗಳು ತಣ್ಣಗೆ/ನೀಲಿ* ಆಗಿವೆಯೇ?", "en-IN": "Any *numbness, or cold or blue fingers or toes*?" },
  swelling: { "hi-IN": "क्या *अचानक सूजन* आई है?", "ta-IN": "*திடீர் வீக்கம்* வந்ததா?", "kn-IN": "*ಹಠಾತ್ ಊತ* ಬಂದಿದೆಯೇ?", "en-IN": "Any *sudden swelling*?" },
  babyMovementReduced: { "hi-IN": "क्या *बच्चे की हलचल कम* हुई है?", "ta-IN": "*குழந்தையின் அசைவு குறைந்ததா*?", "kn-IN": "*ಮಗುವಿನ ಚಲನೆ ಕಡಿಮೆ* ಆಗಿದೆಯೇ?", "en-IN": "Is the *baby moving less*?" },
  vaginalBleeding: { "hi-IN": "क्या *योनि से खून या पानी* आ रहा है?", "ta-IN": "*பிறப்புறுப்பில் இரத்தம் அல்லது நீர்* வருகிறதா?", "kn-IN": "*ಯೋನಿಯಿಂದ ರಕ್ತ ಅಥವಾ ನೀರು* ಬರುತ್ತಿದೆಯೇ?", "en-IN": "Any *bleeding or fluid from the vagina*?" },
  cough: { "hi-IN": "क्या *खाँसी या ज़ुकाम* है?", "ta-IN": "*இருமல் அல்லது சளி* இருக்கிறதா?", "kn-IN": "*ಕೆಮ್ಮು ಅಥವಾ ನೆಗಡಿ* ಇದೆಯೇ?", "en-IN": "Any *cough or cold*?" },
  chestPain: { "hi-IN": "क्या *सीने में दर्द या भारीपन* है?", "ta-IN": "*நெஞ்சு வலி அல்லது அழுத்தம்* உள்ளதா?", "kn-IN": "*ಎದೆ ನೋವು ಅಥವಾ ಭಾರ* ಇದೆಯೇ?", "en-IN": "Any *chest pain or heaviness*?" },
  lowSugar: { "hi-IN": "क्या *पसीना, काँपना, चक्कर या बेहोशी* हुई (शुगर कम)?", "ta-IN": "*வியர்வை, நடுக்கம், தலைசுற்றல் அல்லது மயக்கம்* வந்ததா (சர்க்கரை குறைவு)?", "kn-IN": "*ಬೆವರು, ನಡುಕ, ತಲೆಸುತ್ತು ಅಥವಾ ಮೂರ್ಛೆ* ಆಯಿತೇ (ಸಕ್ಕರೆ ಕಡಿಮೆ)?", "en-IN": "Any *sweating, shaking, dizziness or fainting* (low sugar)?" },
  highSugar: { "hi-IN": "क्या *शुगर 300 से ऊपर*, या *बहुत प्यास और बार-बार पेशाब* है?", "ta-IN": "*சர்க்கரை 300க்கு மேல்*, அல்லது *அதிக தாகம், அடிக்கடி சிறுநீர்* உள்ளதா?", "kn-IN": "*ಸಕ್ಕರೆ 300ಕ್ಕಿಂತ ಹೆಚ್ಚು*, ಅಥವಾ *ತುಂಬಾ ಬಾಯಾರಿಕೆ, ಪದೇ ಪದೇ ಮೂತ್ರ* ಇದೆಯೇ?", "en-IN": "Is *sugar above 300*, or *very thirsty and passing urine often*?" },
  looseMotions: { "hi-IN": "क्या *दस्त (पतले दस्त) बार-बार* हो रहे हैं?", "ta-IN": "*வயிற்றுப்போக்கு அடிக்கடி* உள்ளதா?", "kn-IN": "*ಅತಿಸಾರ ಪದೇ ಪದೇ* ಆಗುತ್ತಿದೆಯೇ?", "en-IN": "*Loose motions again and again*?" },
  lessUrine: { "hi-IN": "क्या *पेशाब बहुत कम* है या *मुँह बहुत सूखा* है?", "ta-IN": "*சிறுநீர் மிகக் குறைவாக* அல்லது *வாய் மிகவும் வறண்டு* உள்ளதா?", "kn-IN": "*ಮೂತ್ರ ತುಂಬಾ ಕಡಿಮೆ* ಅಥವಾ *ಬಾಯಿ ತುಂಬಾ ಒಣಗಿದೆಯೇ*?", "en-IN": "*Passing very little urine* or *very dry mouth*?" },
  headacheVision: { "hi-IN": "क्या *तेज़ सिरदर्द या धुंधला दिखना* है?", "ta-IN": "*கடும் தலைவலி அல்லது மங்கலான பார்வை* உள்ளதா?", "kn-IN": "*ತೀವ್ರ ತಲೆನೋವು ಅಥವಾ ಮಸುಕಾದ ದೃಷ್ಟಿ* ಇದೆಯೇ?", "en-IN": "Any *severe headache or blurred vision*?" },
};
const ANSWER: Partial<Record<AnswerField, Record<Language, string>>> = { pain: { "hi-IN": "0–10", "ta-IN": "0–10", "kn-IN": "0–10", "en-IN": "0–10" } };
const NUM = ["1️⃣", "2️⃣", "3️⃣", "4️⃣"];

const HEAD: Record<Language, { title: string; ask: string }> = {
  "hi-IN": { title: "*आज का हालचाल*", ask: "कृपया बताइए (बोलकर भी जवाब दे सकते हैं):" },
  "ta-IN": { title: "*இன்றைய நலம் விசாரிப்பு*", ask: "தயவுசெய்து சொல்லுங்கள் (குரல் செய்தியாகவும் பதிலளிக்கலாம்):" },
  "kn-IN": { title: "*ಇಂದಿನ ಆರೋಗ್ಯ ವಿಚಾರಣೆ*", ask: "ದಯವಿಟ್ಟು ತಿಳಿಸಿ (ಧ್ವನಿ ಸಂದೇಶದಲ್ಲೂ ಉತ್ತರಿಸಬಹುದು):" },
  "en-IN": { title: "*Today's check-in*", ask: "Please reply (a voice note is fine):" },
};
const ONE_NOTE: Record<Language, string> = {
  "hi-IN": "🎙️ *तीनों सवालों का जवाब एक ही वॉइस नोट में दें*, जैसे: “बुखार नहीं, पानी नहीं आ रहा, दर्द 2”",
  "ta-IN": "🎙️ *மூன்று கேள்விகளுக்கும் ஒரே குரல் செய்தியில் பதில் சொல்லுங்கள்*, எ.கா: “காய்ச்சல் இல்லை, நீர் இல்லை, வலி 2”",
  "kn-IN": "🎙️ *ಮೂರೂ ಪ್ರಶ್ನೆಗಳಿಗೆ ಒಂದೇ ಧ್ವನಿ ಸಂದೇಶದಲ್ಲಿ ಉತ್ತರಿಸಿ*, ಉದಾ: “ಜ್ವರ ಇಲ್ಲ, ನೀರು ಇಲ್ಲ, ನೋವು 2”",
  "en-IN": "🎙️ *Answer all three in ONE voice note*, e.g. “no fever, no pus, pain 2” (or type 1 no 2 no 3 yes)",
};
const HEARD: Record<Language, string> = { "hi-IN": "*हमने यह सुना:*", "ta-IN": "*நாங்கள் கேட்டது:*", "kn-IN": "*ನಾವು ಕೇಳಿದ್ದು:*", "en-IN": "*What we heard:*" };
const LEVEL_LINE: Record<Level, Record<Language, string>> = {
  green: { "hi-IN": "🟢 नतीजा: ठीक", "ta-IN": "🟢 முடிவு: நலம்", "kn-IN": "🟢 ಫಲಿತಾಂಶ: ಚೆನ್ನಾಗಿದೆ", "en-IN": "🟢 Result: doing well" },
  amber: { "hi-IN": "🟡 नतीजा: ध्यान दें, नर्स देखेंगी", "ta-IN": "🟡 முடிவு: கவனம், செவிலியர் பார்ப்பார்", "kn-IN": "🟡 ಫಲಿತಾಂಶ: ಗಮನಿಸಿ, ನರ್ಸ್ ನೋಡುತ್ತಾರೆ", "en-IN": "🟡 Result: watch, a nurse will review" },
  red: { "hi-IN": "🔴 नतीजा: ज़रूरी, नर्स अभी फ़ोन करेंगी", "ta-IN": "🔴 முடிவு: அவசரம், செவிலியர் உடனே அழைப்பார்", "kn-IN": "🔴 ಫಲಿತಾಂಶ: ತುರ್ತು, ನರ್ಸ್ ಈಗಲೇ ಕರೆ ಮಾಡುತ್ತಾರೆ", "en-IN": "🔴 Result: urgent, a nurse will call now" },
};

/**
 * After the answers are scored: each question with the answer we understood
 * (⚠️ on the worrying ones) and the ranked result, so the family can correct
 * a mishearing by replying again.
 */
export function heardRecap(lang: Language, answers: CheckinAnswers, asked: readonly AnswerField[], level: Level): string {
  const [yes, no] = YN[lang].split(" / ");
  const lines = asked
    .filter((f) => answers[f] !== undefined && answers[f] !== null)
    .map((f) => {
      const v = answers[f];
      const word = typeof v === "number" ? `${v}/10` : v ? yes : no;
      return `${isWorrying(f, v) ? "⚠️" : "✅"} ${Q[f][lang].replace(/\*/g, "")} → *${word}*`;
    });
  return [HEARD[lang], ...lines, "", LEVEL_LINE[level][lang]].join("\n");
}

/** The question for one field, with its answer hint. */
export function question(lang: Language, field: AnswerField): string {
  return `${Q[field][lang]} *${(ANSWER[field] ?? YN)[lang]}*`;
}

/** The check-in opener: this care type's own questions, numbered. */
export function startMessage(lang: Language, hospital: string, care: CareType): string {
  const qs = RULEBOOKS[care].required.slice(0, 4).map((f, i) => `${NUM[i]} ${question(lang, f)}`);
  return [`*${hospital}* 🏥`, HEAD[lang].title, "", HEAD[lang].ask, "", ...qs, "", ONE_NOTE[lang]].join("\n");
}

/** One follow-up question when an answer is missing. */
export function askMessage(lang: Language, field: AnswerField): string {
  return question(lang, field);
}

/** Re-ask all missing questions in one numbered message so one follow-up settles them. */
export function askMissingMessage(lang: Language, fields: readonly AnswerField[]): string {
  if (fields.length <= 1) return fields[0] ? question(lang, fields[0]) : "";
  return fields.slice(0, 4).map((f, i) => `${NUM[i]} ${question(lang, f)}`).join("\n");
}

/** For the staff screen: what this patient will be asked, in English. */
export function careQuestionsEn(care: CareType): string[] {
  return RULEBOOKS[care].required.map((f) => Q[f]["en-IN"].replace(/\*/g, ""));
}
