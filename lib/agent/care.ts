import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { parseRulebook } from "@/lib/triage/rules-engine";
import type { AnswerField, Rulebook } from "@/lib/triage/types";
import cSection from "@/content/rules/c-section.json";
import surgery from "@/content/rules/surgery.json";
import dengue from "@/content/rules/dengue.json";
import fever from "@/content/rules/fever.json";
import fracture from "@/content/rules/fracture.json";
import pregnancy from "@/content/rules/pregnancy.json";
import general from "@/content/rules/general.json";
import respiratory from "@/content/rules/respiratory.json";

// Which follow-up a patient gets, decided by CODE from the approved plan's own
// words (never by the model). Each care type has its own signed rulebook and
// its own check-in questions, in the family's language.

export const CARE_TYPES = ["c-section", "surgery", "fracture", "dengue", "fever", "respiratory", "pregnancy", "general"] as const;
export type CareType = (typeof CARE_TYPES)[number];

export const RULEBOOKS: Record<CareType, Rulebook> = {
  "c-section": parseRulebook(cSection),
  surgery: parseRulebook(surgery),
  fracture: parseRulebook(fracture),
  dengue: parseRulebook(dengue),
  fever: parseRulebook(fever),
  respiratory: parseRulebook(respiratory),
  pregnancy: parseRulebook(pregnancy),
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
  general: "General illness",
};

// Order matters: specific conditions first, broad ones last.
const MATCHERS: Array<[CareType, RegExp]> = [
  ["dengue", /\bdengue\b|platelet|डेंगू|டெங்கு|ಡೆಂಗ್ಯೂ/i],
  ["pregnancy", /pregnan|antenatal|\banc\b|gestation|\bweeks? (pregnant|gestation)|fo?etal|baby('s)? movement|trimester|गर्भ|கர்ப்ப|ಗರ್ಭ/i],
  ["fracture", /fracture|\borif\b|plaster|\bcast\b|ortho|femur|tibia|fibula|humerus|radius|\bk-?wire|nailing|crutch|walker|हड्डी|எலும்பு|ಮೂಳೆ/i],
  ["surgery", /surger|ectomy|laparoscop|operat|incision|sutur|stitch|\bwound\b|hernia|appendic|ऑपरेशन|टांक|அறுவை|தையல்|ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ|ಹೊಲಿಗೆ/i],
  // Cough or cold (with or without viral fever): ask fever, cough and breathing.
  ["respiratory", /\bcough|\bcold\b|sore throat|throat infection|pharyngitis|tonsil|\burti\b|\blrti\b|bronchit|pneumonia|chest infection|sinusit|\bflu\b|influenza|खांसी|खाँसी|सर्दी|जुकाम|இருமல்|சளி|ಕೆಮ್ಮು|ನೆಗಡಿ/i],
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

/** The question for one field, with its answer hint. */
export function question(lang: Language, field: AnswerField): string {
  return `${Q[field][lang]} *${(ANSWER[field] ?? YN)[lang]}*`;
}

/** The check-in opener: this care type's own questions, numbered. */
export function startMessage(lang: Language, hospital: string, care: CareType): string {
  const qs = RULEBOOKS[care].required.slice(0, 4).map((f, i) => `${NUM[i]} ${question(lang, f)}`);
  return [`*${hospital}* 🏥`, HEAD[lang].title, "", HEAD[lang].ask, "", ...qs].join("\n");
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
