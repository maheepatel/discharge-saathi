import type { Language } from "@/lib/config/constants";

// Everything the WhatsApp agent says. Fixed templates only: the model never
// writes text to a family (THREAT_MODEL T3, T10). WhatsApp formatting:
// *bold*, numbered lines, ```monospace``` (used for the medicine table).
// Native script for clear text-to-speech. Voice notes read the same text
// without the formatting marks (see speakable()).
// ⚠️ Tamil and Kannada wording needs a native speaker's review before real use.

export type AgentKey =
  | "start"
  | "fever"
  | "woundDischarge"
  | "pain"
  | "green"
  | "amber"
  | "red"
  | "unknown"
  | "notApproved"
  | "voiceFailed"
  | "linked"
  | "badCode";

type Pack = Record<AgentKey, string> & { labels: { medicines: string; warn: string; follow: string; emergency: string; table: [string, string, string, string] } };

const T: Record<Language, Pack> = {
  "hi-IN": {
    start: "*{h}* 🏥\n*आज का हालचाल*\n\nकृपया बताइए (बोलकर भी जवाब दे सकते हैं):\n\n1️⃣ बुखार है? *हाँ / नहीं*\n2️⃣ टांकों से पानी या मवाद? *हाँ / नहीं*\n3️⃣ दर्द कितना है? *0 से 10*",
    fever: "1️⃣ क्या *बुखार* है?\n*हाँ / नहीं*",
    woundDischarge: "2️⃣ क्या *टांकों से पानी या मवाद* आ रहा है?\n*हाँ / नहीं*",
    pain: "3️⃣ *दर्द* कितना है?\n*0* (बिल्कुल नहीं) से *10* (बहुत ज़्यादा)",
    green: "✅ *धन्यवाद! सब ठीक लग रहा है।*\n\n• दवाइयाँ समय पर लेते रहिए\n• टांके साफ़ और सूखे रखिए\n\nअगला हालचाल हम ख़ुद पूछेंगे।",
    amber: "🟠 *धन्यवाद।*\n\nनर्स आपकी जानकारी देखेंगी और ज़रूरत हो तो *फ़ोन करेंगी*।",
    red: "🔴 *नर्स आपको 2 घंटे के अंदर फ़ोन करेंगी।*\n\nइनमें से कुछ भी हो तो *तुरंत 108* पर कॉल करें:\n• साँस में तकलीफ़\n• बहुत ज़्यादा खून\n• बेहोशी",
    unknown: "यह नंबर किसी डिस्चार्ज से जुड़ा नहीं है।\nकृपया वार्ड डेस्क से अपना *डिस्चार्ज कार्ड* लें और उसका QR स्कैन करें।",
    notApproved: "⏳ आपकी देखभाल योजना अभी *अस्पताल में तैयार* हो रही है।\nतैयार होते ही हम संदेश भेजेंगे।",
    voiceFailed: "🎙️ माफ़ कीजिए, आवाज़ साफ़ नहीं सुनाई दी।\nकृपया *फिर से बोलिए* या *लिखकर* भेजिए।",
    linked: "✅ *जुड़ गए!* अब {h} से आपको देखभाल संदेश मिलेंगे।",
    badCode: "यह कोड काम नहीं कर रहा (पुराना या पहले इस्तेमाल हो चुका)।\nकृपया वार्ड डेस्क से *नया QR* लें।",
    labels: { medicines: "💊 आपकी दवाइयाँ", warn: "⚠️ अस्पताल को फ़ोन करें अगर", follow: "📅 अगली जाँच", emergency: "🚑 इमरजेंसी: *108*", table: ["दवा", "खुराक", "सु-दो-रा", "दिन"] },
  },
  "ta-IN": {
    start: "*{h}* 🏥\n*இன்றைய நலம் விசாரிப்பு*\n\nதயவுசெய்து சொல்லுங்கள் (குரல் செய்தியாகவும் பதிலளிக்கலாம்):\n\n1️⃣ காய்ச்சல் இருக்கிறதா? *ஆம் / இல்லை*\n2️⃣ தையலில் நீர் அல்லது சீழ்? *ஆம் / இல்லை*\n3️⃣ வலி எவ்வளவு? *0 முதல் 10*",
    fever: "1️⃣ *காய்ச்சல்* இருக்கிறதா?\n*ஆம் / இல்லை*",
    woundDischarge: "2️⃣ *தையலில் நீர் அல்லது சீழ்* வருகிறதா?\n*ஆம் / இல்லை*",
    pain: "3️⃣ *வலி* எவ்வளவு?\n*0* (இல்லை) முதல் *10* (மிக அதிகம்)",
    green: "✅ *நன்றி! எல்லாம் சரியாக உள்ளது.*\n\n• மருந்துகளை நேரத்திற்கு எடுத்துக்கொள்ளுங்கள்\n• தையலை சுத்தமாகவும் உலர்வாகவும் வையுங்கள்",
    amber: "🟠 *நன்றி.*\n\nசெவிலியர் உங்கள் தகவலைப் பார்த்து தேவைப்பட்டால் *அழைப்பார்*.",
    red: "🔴 *செவிலியர் 2 மணி நேரத்திற்குள் அழைப்பார்.*\n\nஇவற்றில் எதுவும் இருந்தால் *உடனே 108*:\n• மூச்சுத் திணறல்\n• அதிக இரத்தப்போக்கு\n• மயக்கம்",
    unknown: "இந்த எண் எந்த டிஸ்சார்ஜுடனும் இணைக்கப்படவில்லை.\nவார்டு மேசையில் *டிஸ்சார்ஜ் அட்டை* பெற்று QR ஐ ஸ்கேன் செய்யுங்கள்.",
    notApproved: "⏳ உங்கள் பராமரிப்புத் திட்டம் *மருத்துவமனையில் தயாராகிறது*.\nதயாரானதும் செய்தி அனுப்புவோம்.",
    voiceFailed: "🎙️ மன்னிக்கவும், குரல் தெளிவாக இல்லை.\n*மீண்டும் சொல்லுங்கள்* அல்லது *எழுதி* அனுப்புங்கள்.",
    linked: "✅ *இணைக்கப்பட்டது!* இனி {h} இலிருந்து பராமரிப்புச் செய்திகள் வரும்.",
    badCode: "இந்தக் குறியீடு வேலை செய்யவில்லை.\nவார்டு மேசையில் *புதிய QR* பெறுங்கள்.",
    labels: { medicines: "💊 உங்கள் மருந்துகள்", warn: "⚠️ மருத்துவமனையை அழையுங்கள்", follow: "📅 அடுத்த பரிசோதனை", emergency: "🚑 அவசரம்: *108*", table: ["மருந்து", "அளவு", "கா-ம-இ", "நாள்"] },
  },
  "kn-IN": {
    start: "*{h}* 🏥\n*ಇಂದಿನ ಆರೋಗ್ಯ ವಿಚಾರಣೆ*\n\nದಯವಿಟ್ಟು ತಿಳಿಸಿ (ಧ್ವನಿ ಸಂದೇಶದಲ್ಲೂ ಉತ್ತರಿಸಬಹುದು):\n\n1️⃣ ಜ್ವರ ಇದೆಯೇ? *ಹೌದು / ಇಲ್ಲ*\n2️⃣ ಹೊಲಿಗೆಯಿಂದ ನೀರು ಅಥವಾ ಕೀವು? *ಹೌದು / ಇಲ್ಲ*\n3️⃣ ನೋವು ಎಷ್ಟು? *0 ರಿಂದ 10*",
    fever: "1️⃣ *ಜ್ವರ* ಇದೆಯೇ?\n*ಹೌದು / ಇಲ್ಲ*",
    woundDischarge: "2️⃣ *ಹೊಲಿಗೆಯಿಂದ ನೀರು ಅಥವಾ ಕೀವು* ಬರುತ್ತಿದೆಯೇ?\n*ಹೌದು / ಇಲ್ಲ*",
    pain: "3️⃣ *ನೋವು* ಎಷ್ಟು?\n*0* (ಇಲ್ಲ) ರಿಂದ *10* (ತುಂಬಾ)",
    green: "✅ *ಧನ್ಯವಾದ! ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆ.*\n\n• ಔಷಧಿಗಳನ್ನು ಸಮಯಕ್ಕೆ ತೆಗೆದುಕೊಳ್ಳಿ\n• ಹೊಲಿಗೆಯನ್ನು ಸ್ವಚ್ಛವಾಗಿ, ಒಣಗಿರುವಂತೆ ಇಡಿ",
    amber: "🟠 *ಧನ್ಯವಾದ.*\n\nನರ್ಸ್ ನಿಮ್ಮ ಮಾಹಿತಿ ನೋಡಿ ಅಗತ್ಯವಿದ್ದರೆ *ಕರೆ ಮಾಡುತ್ತಾರೆ*.",
    red: "🔴 *ನರ್ಸ್ 2 ಗಂಟೆಗಳಲ್ಲಿ ಕರೆ ಮಾಡುತ್ತಾರೆ.*\n\nಇವುಗಳಲ್ಲಿ ಯಾವುದಾದರೂ ಇದ್ದರೆ *ತಕ್ಷಣ 108*:\n• ಉಸಿರಾಟದ ತೊಂದರೆ\n• ಹೆಚ್ಚು ರಕ್ತಸ್ರಾವ\n• ಪ್ರಜ್ಞೆ ತಪ್ಪುವುದು",
    unknown: "ಈ ಸಂಖ್ಯೆ ಯಾವುದೇ ಡಿಸ್ಚಾರ್ಜ್‌ಗೆ ಜೋಡಣೆಯಾಗಿಲ್ಲ.\nವಾರ್ಡ್ ಡೆಸ್ಕ್‌ನಲ್ಲಿ *ಡಿಸ್ಚಾರ್ಜ್ ಕಾರ್ಡ್* ಪಡೆದು QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ.",
    notApproved: "⏳ ನಿಮ್ಮ ಆರೈಕೆ ಯೋಜನೆ *ಆಸ್ಪತ್ರೆಯಲ್ಲಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ*.\nಸಿದ್ಧವಾದ ತಕ್ಷಣ ಸಂದೇಶ ಕಳುಹಿಸುತ್ತೇವೆ.",
    voiceFailed: "🎙️ ಕ್ಷಮಿಸಿ, ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿಲ್ಲ.\n*ಮತ್ತೆ ಹೇಳಿ* ಅಥವಾ *ಬರೆದು* ಕಳುಹಿಸಿ.",
    linked: "✅ *ಜೋಡಿಸಲಾಗಿದೆ!* ಇನ್ನು {h} ಇಂದ ಆರೈಕೆ ಸಂದೇಶಗಳು ಬರುತ್ತವೆ.",
    badCode: "ಈ ಕೋಡ್ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ.\nವಾರ್ಡ್ ಡೆಸ್ಕ್‌ನಲ್ಲಿ *ಹೊಸ QR* ಪಡೆಯಿರಿ.",
    labels: { medicines: "💊 ನಿಮ್ಮ ಔಷಧಿಗಳು", warn: "⚠️ ಆಸ್ಪತ್ರೆಗೆ ಕರೆ ಮಾಡಿ", follow: "📅 ಮುಂದಿನ ತಪಾಸಣೆ", emergency: "🚑 ತುರ್ತು: *108*", table: ["ಔಷಧಿ", "ಪ್ರಮಾಣ", "ಬೆ-ಮ-ರಾ", "ದಿನ"] },
  },
  "en-IN": {
    start: "*{h}* 🏥\n*Today's check-in*\n\nPlease reply (a voice note is fine):\n\n1️⃣ Any fever? *Yes / No*\n2️⃣ Fluid or pus from the stitches? *Yes / No*\n3️⃣ Pain? *0 to 10*",
    fever: "1️⃣ Any *fever*?\n*Yes / No*",
    woundDischarge: "2️⃣ Any *fluid or pus from the stitches*?\n*Yes / No*",
    pain: "3️⃣ How much *pain*?\n*0* (none) to *10* (worst)",
    green: "✅ *Thank you! Everything looks fine.*\n\n• Keep taking your medicines on time\n• Keep the stitches clean and dry\n\nWe'll check in again on the next day.",
    amber: "🟠 *Thank you.*\n\nThe nurse will look at your answers and *call if needed*.",
    red: "🔴 *The nurse will call you within 2 hours.*\n\nCall *108 now* if there is:\n• Trouble breathing\n• Heavy bleeding\n• Fainting",
    unknown: "This number isn't linked to a discharge.\nPlease scan the QR on your *discharge report*, or ask the ward desk for it.",
    notApproved: "⏳ Your care plan is still being *prepared at the hospital*.\nWe'll message you when it's ready.",
    voiceFailed: "🎙️ Sorry, the voice note wasn't clear.\nPlease *say it again* or *type it*.",
    linked: "✅ *You're connected!* {h} will send your care messages here.",
    badCode: "This code doesn't work (old or already used).\nPlease ask the ward desk for a *new QR*.",
    labels: { medicines: "💊 Your medicines", warn: "⚠️ Call the hospital if", follow: "📅 Next check-up", emergency: "🚑 Emergency: *108*", table: ["Medicine", "Dose", "M-A-N", "Days"] },
  },
};

export function agentText(lang: Language, key: AgentKey, hospital: string): string {
  return T[lang][key].replace("{h}", hospital);
}

export function labels(lang: Language) {
  return T[lang].labels;
}

const OR_WORD: Record<Language, string> = { "hi-IN": "या", "ta-IN": "அல்லது", "kn-IN": "ಅಥವಾ", "en-IN": "or" };
const TO_WORD: Record<Language, string> = { "hi-IN": "से", "ta-IN": "முதல்", "kn-IN": "ರಿಂದ", "en-IN": "to" };

/**
 * Text for the voice note, written the way a person would SAY it: no
 * formatting marks, emoji, bullets or rules; "हाँ / नहीं" is read as
 * "हाँ या नहीं" (never "slash" or "by"); dashes and dots become pauses.
 */
export function speakable(text: string, lang: Language = "en-IN"): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_~`]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{20E3}\u{2500}-\u{257F}\u{2B50}-\u{2B55}]/gu, "")
    // "हाँ / नहीं", "ठंडी/नीली" → "हाँ या नहीं"; not inside numbers like 1/2 tablets.
    .replace(/\s*\/\s*(?=\D)/g, ` ${OR_WORD[lang]} `)
    // "0-10" or "0 to 10" style ranges stay numbers; a dose code like 1-0-1 is never spoken.
    .replace(/\b(\d+)\s*[-–]\s*(\d+)\b(?!\s*[-–]\s*\d)/g, `$1 ${TO_WORD[lang]} $2`)
    .replace(/\s+[—–|·•]\s+|[•·|]/g, ", ")
    .replace(/\n+/g, ". ")
    .replace(/\s*([,.])\s*(?:[,.]\s*)+/g, "$1 ")
    .replace(/\s+/g, " ")
    .replace(/^[,.\s]+/, "")
    .trim();
}
