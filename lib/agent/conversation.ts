import { familySpokenEnglish } from "@/lib/text/patient-dose";
import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";

// Things a patient or caregiver can ask for at any time on WhatsApp:
//   SUMMARY  -> hear the approved discharge summary, in their language
//   LANGUAGE -> switch the conversation language (remembered from then on)
// Detection is plain keyword matching in 4 languages (no model), on short messages.

const LANG_NAMES: Array<[Language, RegExp]> = [
  ["hi-IN", /^(hindi|हिंदी|हिन्दी|ஹிந்தி|ಹಿಂದಿ)$/i],
  ["ta-IN", /^(tamil|தமிழ்|तमिल|ತಮಿಳು)$/i],
  ["kn-IN", /^(kannada|ಕನ್ನಡ|कन्नड़|कन्नड|கன்னடம்)$/i],
  ["en-IN", /^(english|अंग्रेज़ी|अंग्रेजी|इंग्लिश|ஆங்கிலம்|ಇಂಗ್ಲಿಷ್)$/i],
];
const LANG_MENU_WORD = /^(language|change language|lang|bhasha|भाषा|भाषा बदलें|மொழி|ಭಾಷೆ)$/i;
const MENU_ORDER: Language[] = ["hi-IN", "ta-IN", "kn-IN", "en-IN"];

const clean = (text: string) => text.trim().toLowerCase().replace(/[.!?,।]+$/u, "").replace(/\s+/g, " ").replace(/^(in|to|switch to|change to|please)\s+/, "").replace(/\s+(please|mein|me|में|language)$/u, "");

/** "Tamil" / "தமிழ்" / "2" (right after the menu) -> a language; "language" -> the menu. */
export function languageIntent(text: string, menuOpen: boolean): Language | "menu" | null {
  if (!text || text.length > 40) return null;
  const t = clean(text);
  if (LANG_MENU_WORD.test(t)) return "menu";
  for (const [lang, re] of LANG_NAMES) if (re.test(t)) return lang;
  if (menuOpen && /^[1-4]$/.test(t)) return MENU_ORDER[Number(t) - 1]!;
  return null;
}

const SUMMARY_WORDS = /\b(summary|discharge (summary|paper|sheet)|my plan|what did (the )?doctor say)\b|सारांश|पर्चा|समरी|डिस्चार्ज|क्या लिखा|सुनाओ|சுருக்கம்|சம்மரி|டிஸ்சார்ஜ்|ಸಾರಾಂಶ|ಸಮ್ಮರಿ|ಡಿಸ್ಚಾರ್ಜ್/i;

/** "SUMMARY", "summary batao", "डिस्चार्ज में क्या लिखा है?" ... */
export function wantsSummary(text: string): boolean {
  return Boolean(text) && text.length <= 160 && SUMMARY_WORDS.test(text);
}

export const LANGUAGE_MENU = "🌐 *Choose your language · अपनी भाषा चुनें*\n\n1️⃣ हिंदी\n2️⃣ தமிழ்\n3️⃣ ಕನ್ನಡ\n4️⃣ English\n\nReply with the number or the name.";

const SET: Record<Language, string> = {
  "hi-IN": "✅ ठीक है, अब से *हिंदी* में बात करेंगे।",
  "ta-IN": "✅ சரி, இனி *தமிழில்* பேசுவோம்.",
  "kn-IN": "✅ ಸರಿ, ಇನ್ನು ಮುಂದೆ *ಕನ್ನಡದಲ್ಲಿ* ಮಾತನಾಡೋಣ.",
  "en-IN": "✅ Okay, we'll talk in *English* from now on.",
};
const HELP: Record<Language, string> = {
  "hi-IN": "*आप कभी भी लिख या बोल सकते हैं:*\n- *डॉक्टर से मिलना है*: डॉक्टर से मिलने का समय लें\n- *QUESTIONS*: आज के 3 ज़रूरी सवाल, एक वॉइस नोट में जवाब दें\n- *REMINDER*: अभी की दवाइयाँ\n- *SUMMARY*: अपनी डिस्चार्ज जानकारी फिर से सुनें\n- *LANGUAGE*: भाषा बदलें (या बस किसी भी भाषा में बोलें, जवाब उसी में आएगा)\n- बीमारी, खाना, नहाना, दवा के बारे में कोई भी सवाल पूछें\n- *नर्स से बात*: सवाल सीधे नर्स/डॉक्टर को\n- 📷 दवा के पत्ते की फ़ोटो भेजें: कौन-सी दवा है, कब लेनी है\n- कोई तकलीफ़ हो तो बोलकर बताएँ",
  "ta-IN": "*எப்போது வேண்டுமானாலும் எழுதலாம் அல்லது பேசலாம்:*\n- *அப்பாயிண்ட்மெண்ட்*: மருத்துவரைப் பார்க்க நேரம் பதிவு\n- *QUESTIONS*: இன்றைய 3 முக்கிய கேள்விகள், ஒரே குரல் செய்தியில் பதில்\n- *REMINDER*: இப்போதைய மருந்துகள்\n- *SUMMARY*: டிஸ்சார்ஜ் விவரங்களை மீண்டும் கேளுங்கள்\n- *LANGUAGE*: மொழியை மாற்றுங்கள் (அல்லது எந்த மொழியிலும் பேசுங்கள், அதிலேயே பதில்)\n- நோய், உணவு, குளியல், மருந்து பற்றி எந்தக் கேள்வியும் கேளுங்கள்\n- *நர்ஸ் கிட்ட பேசணும்*: கேள்வி நேரடியாக செவிலியர்/மருத்துவருக்கு\n- 📷 மாத்திரை அட்டையின் படம் அனுப்புங்கள்: எந்த மருந்து, எப்போது\n- ஏதாவது பிரச்சனை இருந்தால் பேசிச் சொல்லுங்கள்",
  "kn-IN": "*ಯಾವಾಗ ಬೇಕಾದರೂ ಬರೆಯಿರಿ ಅಥವಾ ಮಾತನಾಡಿ:*\n- *ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್*: ವೈದ್ಯರನ್ನು ಭೇಟಿ ಮಾಡುವ ಸಮಯ ಪಡೆಯಿರಿ\n- *QUESTIONS*: ಇಂದಿನ 3 ಮುಖ್ಯ ಪ್ರಶ್ನೆಗಳು, ಒಂದೇ ಧ್ವನಿ ಸಂದೇಶದಲ್ಲಿ ಉತ್ತರಿಸಿ\n- *REMINDER*: ಈಗಿನ ಔಷಧಿಗಳು\n- *SUMMARY*: ಡಿಸ್ಚಾರ್ಜ್ ಮಾಹಿತಿ ಮತ್ತೆ ಕೇಳಿ\n- *LANGUAGE*: ಭಾಷೆ ಬದಲಾಯಿಸಿ (ಅಥವಾ ಯಾವ ಭಾಷೆಯಲ್ಲಾದರೂ ಮಾತನಾಡಿ, ಅದೇ ಭಾಷೆಯಲ್ಲಿ ಉತ್ತರ)\n- ಕಾಯಿಲೆ, ಊಟ, ಸ್ನಾನ, ಔಷಧಿ ಬಗ್ಗೆ ಯಾವುದೇ ಪ್ರಶ್ನೆ ಕೇಳಿ\n- *ನರ್ಸ್ ಜೊತೆ ಮಾತನಾಡಬೇಕು*: ಪ್ರಶ್ನೆ ನೇರವಾಗಿ ನರ್ಸ್/ವೈದ್ಯರಿಗೆ\n- 📷 ಮಾತ್ರೆ ಸ್ಟ್ರಿಪ್‌ನ ಫೋಟೋ ಕಳುಹಿಸಿ: ಯಾವ ಔಷಧ, ಯಾವಾಗ\n- ಯಾವುದೇ ತೊಂದರೆ ಇದ್ದರೆ ಮಾತನಾಡಿ ತಿಳಿಸಿ",
  "en-IN": "*You can write or speak anytime:*\n- *Book appointment*: get a time to see the doctor\n- *QUESTIONS*: today's 3 most important questions for your illness; answer in one voice note\n- *REMINDER*: the medicines due now\n- *SUMMARY*: hear your discharge summary again\n- *LANGUAGE*: change the language (or just speak in any language; we reply in it)\n- Ask any question about the illness, food, bathing or medicines\n- *Talk to nurse*: your question goes straight to the nurse/doctor\n- 📷 Send a photo of a tablet strip: which medicine it is and when to take it\n- Tell us by voice if anything is wrong",
};
const SUMMARY_TITLE: Record<Language, string> = {
  "hi-IN": "📄 *आपकी डिस्चार्ज जानकारी*",
  "ta-IN": "📄 *உங்கள் டிஸ்சார்ஜ் விவரங்கள்*",
  "kn-IN": "📄 *ನಿಮ್ಮ ಡಿಸ್ಚಾರ್ಜ್ ಮಾಹಿತಿ*",
  "en-IN": "📄 *Your discharge summary*",
};
const NO_PLAN: Record<Language, string> = {
  "hi-IN": "⏳ आपकी डिस्चार्ज जानकारी अभी तैयार नहीं है। नर्स के मंज़ूरी देते ही भेजेंगे।",
  "ta-IN": "⏳ உங்கள் டிஸ்சார்ஜ் விவரங்கள் இன்னும் தயாராகவில்லை. செவிலியர் அனுமதித்தவுடன் அனுப்புவோம்.",
  "kn-IN": "⏳ ನಿಮ್ಮ ಡಿಸ್ಚಾರ್ಜ್ ಮಾಹಿತಿ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ. ನರ್ಸ್ ಅನುಮೋದಿಸಿದ ತಕ್ಷಣ ಕಳುಹಿಸುತ್ತೇವೆ.",
  "en-IN": "⏳ Your discharge summary isn't ready yet. We'll send it as soon as the nurse approves it.",
};
const TRANSLATED_NOTE: Record<Language, string> = {
  "hi-IN": "_(अस्पताल की मंज़ूर की गई योजना से अनुवाद। शक हो तो वार्ड को फ़ोन करें।)_",
  "ta-IN": "_(மருத்துவமனை அனுமதித்த திட்டத்திலிருந்து மொழிபெயர்ப்பு. சந்தேகம் இருந்தால் வார்டை அழையுங்கள்.)_",
  "kn-IN": "_(ಆಸ್ಪತ್ರೆ ಅನುಮೋದಿಸಿದ ಯೋಜನೆಯಿಂದ ಅನುವಾದ. ಸಂದೇಹವಿದ್ದರೆ ವಾರ್ಡ್‌ಗೆ ಕರೆ ಮಾಡಿ.)_",
  "en-IN": "",
};

export const languageSetText = (lang: Language) => `${SET[lang]}\n\n${HELP[lang]}`;
export const helpText = (lang: Language) => HELP[lang];
export const summaryTitle = (lang: Language) => SUMMARY_TITLE[lang];
export const noPlanText = (lang: Language) => NO_PLAN[lang];
export const translatedNote = (lang: Language) => TRANSLATED_NOTE[lang];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function spokenDate(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : iso;
}

/**
 * The approved plan as plain English sentences, built by code from the approved
 * fields only (then translated for the family). Nothing is added or inferred.
 */
export function summaryEnglish(fields: PlanFields, hospital: string): string {
  const out: string[] = [`Your discharge summary from ${hospital}.`];
  if (fields.notes) out.push(`${fields.notes.replace(/\.$/, "")}.`);
  if (fields.medicines.length) {
    // "Paracetamol, 1 tablet, morning and night, for 5 days": how many and when, not the strength.
    const meds = fields.medicines.slice(0, 10).map((m) => familySpokenEnglish(m));
    out.push(`Your medicines: ${meds.join("; ")}.`);
  }
  if (fields.woundCare.length) out.push(`Wound care: ${fields.woundCare.slice(0, 5).join("; ")}.`);
  if (fields.diet?.length) out.push(`Food: ${fields.diet.slice(0, 5).join("; ")}.`);
  if (fields.activity.length) out.push(`At home: ${fields.activity.slice(0, 5).join("; ")}.`);
  if (fields.warningSigns.length) out.push(`Come to the hospital at once if there is: ${fields.warningSigns.slice(0, 8).join("; ")}.`);
  const fu = [spokenDate(fields.followUpDate), fields.followUpWith].filter(Boolean).join(", with ");
  if (fu) out.push(`Next doctor visit: ${fu}.`);
  out.push("In an emergency, call 108.");
  return out.join(" ").replace(/\.\./g, ".");
}

// STOP: the family can end all messages from this number at any time (WhatsApp
// policy and plain respect). Sending START <code> from a new card turns them back on.
const STOP_WORDS = /^(stop|unsubscribe|stop messages|band karo|bandh karo|बंद|बंद करो|बंद करें|நிறுத்து|நிறுத்துங்கள்|ನಿಲ್ಲಿಸಿ)$/i;

/** "STOP", "band karo", "बंद करो" ... (whole message only, so "stop the bleeding?" is not an opt-out). */
export function wantsStop(text: string): boolean {
  if (!text || text.length > 30) return false;
  return STOP_WORDS.test(text.trim().toLowerCase().replace(/[.!।]+$/u, "").replace(/\s+/g, " "));
}

const STOPPED: Record<Language, string> = {
  "hi-IN": "🔕 ठीक है, इस नंबर पर अब कोई संदेश नहीं आएगा। तबीयत बिगड़े तो 108 पर कॉल करें या अस्पताल जाएँ।",
  "ta-IN": "🔕 சரி, இந்த எண்ணுக்கு இனி செய்திகள் வராது. உடல்நிலை மோசமானால் 108 ஐ அழையுங்கள் அல்லது மருத்துவமனைக்குச் செல்லுங்கள்.",
  "kn-IN": "🔕 ಸರಿ, ಈ ಸಂಖ್ಯೆಗೆ ಇನ್ನು ಸಂದೇಶಗಳು ಬರುವುದಿಲ್ಲ. ಆರೋಗ್ಯ ಹದಗೆಟ್ಟರೆ 108 ಗೆ ಕರೆ ಮಾಡಿ ಅಥವಾ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ.",
  "en-IN": "🔕 Okay, this number will get no more messages. If things get worse, call 108 or go to the hospital.",
};
export const stoppedText = (lang: Language) => STOPPED[lang];
