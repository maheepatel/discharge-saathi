import type { Language } from "@/lib/config/constants";

// Everything the WhatsApp agent says. Fixed templates only: the model never
// writes text to a family (THREAT_MODEL T3, T10). Native script for clear TTS.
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
  | "voiceFailed";

const T: Record<Language, Record<AgentKey, string>> = {
  "hi-IN": {
    start: "नमस्ते! {h} से आपका हालचाल पूछ रहे हैं। कृपया बताइए: बुखार है? टांकों से पानी या मवाद आ रहा है? दर्द 0 से 10 में कितना है? आप बोलकर भी जवाब दे सकते हैं।",
    fever: "क्या बुखार है? हाँ या नहीं।",
    woundDischarge: "क्या टांकों से पानी या मवाद आ रहा है? हाँ या नहीं।",
    pain: "दर्द 0 से 10 में कितना है?",
    green: "धन्यवाद! सब ठीक लग रहा है। दवाइयाँ समय पर लेते रहिए।",
    amber: "धन्यवाद। नर्स आपकी जानकारी देखेंगी और ज़रूरत हो तो फ़ोन करेंगी।",
    red: "नर्स आपको 2 घंटे के अंदर फ़ोन करेंगी। साँस में तकलीफ़, बहुत खून या बेहोशी हो तो तुरंत 108 पर कॉल करें।",
    unknown: "यह नंबर किसी डिस्चार्ज से जुड़ा नहीं है। कृपया वार्ड डेस्क से अपना कार्ड लें।",
    notApproved: "आपकी देखभाल योजना अभी अस्पताल में तैयार हो रही है। तैयार होते ही हम संदेश भेजेंगे।",
    voiceFailed: "माफ़ कीजिए, आवाज़ साफ़ नहीं सुनाई दी। कृपया फिर से बोलिए या लिखकर भेजिए।",
  },
  "ta-IN": {
    start: "வணக்கம்! {h} மருத்துவமனையிலிருந்து நலம் விசாரிக்கிறோம். காய்ச்சல் இருக்கிறதா? தையலில் இருந்து நீர் அல்லது சீழ் வருகிறதா? வலி 0 முதல் 10 வரை எவ்வளவு? குரல் செய்தியாகவும் பதில் சொல்லலாம்.",
    fever: "காய்ச்சல் இருக்கிறதா? ஆம் அல்லது இல்லை.",
    woundDischarge: "தையலில் இருந்து நீர் அல்லது சீழ் வருகிறதா? ஆம் அல்லது இல்லை.",
    pain: "வலி 0 முதல் 10 வரை எவ்வளவு?",
    green: "நன்றி! எல்லாம் சரியாக உள்ளது. மருந்துகளை நேரத்திற்கு எடுத்துக்கொள்ளுங்கள்.",
    amber: "நன்றி. செவிலியர் உங்கள் தகவலைப் பார்த்து தேவைப்பட்டால் அழைப்பார்.",
    red: "செவிலியர் 2 மணி நேரத்திற்குள் உங்களை அழைப்பார். மூச்சுத் திணறல், அதிக இரத்தப்போக்கு அல்லது மயக்கம் இருந்தால் உடனே 108 அழையுங்கள்.",
    unknown: "இந்த எண் எந்த டிஸ்சார்ஜுடனும் இணைக்கப்படவில்லை. வார்டு மேசையில் உங்கள் அட்டையைப் பெறுங்கள்.",
    notApproved: "உங்கள் பராமரிப்புத் திட்டம் தயாராகிறது. தயாரானதும் செய்தி அனுப்புவோம்.",
    voiceFailed: "மன்னிக்கவும், குரல் தெளிவாக கேட்கவில்லை. மீண்டும் சொல்லுங்கள் அல்லது எழுதி அனுப்புங்கள்.",
  },
  "kn-IN": {
    start: "ನಮಸ್ಕಾರ! {h} ಆಸ್ಪತ್ರೆಯಿಂದ ಆರೋಗ್ಯ ವಿಚಾರಿಸುತ್ತಿದ್ದೇವೆ. ಜ್ವರ ಇದೆಯೇ? ಹೊಲಿಗೆಯಿಂದ ನೀರು ಅಥವಾ ಕೀವು ಬರುತ್ತಿದೆಯೇ? ನೋವು 0 ರಿಂದ 10 ರಲ್ಲಿ ಎಷ್ಟು? ಧ್ವನಿ ಸಂದೇಶದಲ್ಲೂ ಉತ್ತರಿಸಬಹುದು.",
    fever: "ಜ್ವರ ಇದೆಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ.",
    woundDischarge: "ಹೊಲಿಗೆಯಿಂದ ನೀರು ಅಥವಾ ಕೀವು ಬರುತ್ತಿದೆಯೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ.",
    pain: "ನೋವು 0 ರಿಂದ 10 ರಲ್ಲಿ ಎಷ್ಟು?",
    green: "ಧನ್ಯವಾದ! ಎಲ್ಲವೂ ಸರಿಯಾಗಿದೆ. ಔಷಧಿಗಳನ್ನು ಸಮಯಕ್ಕೆ ತೆಗೆದುಕೊಳ್ಳಿ.",
    amber: "ಧನ್ಯವಾದ. ನರ್ಸ್ ನಿಮ್ಮ ಮಾಹಿತಿಯನ್ನು ನೋಡಿ ಅಗತ್ಯವಿದ್ದರೆ ಕರೆ ಮಾಡುತ್ತಾರೆ.",
    red: "ನರ್ಸ್ 2 ಗಂಟೆಗಳಲ್ಲಿ ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತಾರೆ. ಉಸಿರಾಟದ ತೊಂದರೆ, ಹೆಚ್ಚು ರಕ್ತಸ್ರಾವ ಅಥವಾ ಪ್ರಜ್ಞೆ ತಪ್ಪಿದರೆ ತಕ್ಷಣ 108 ಗೆ ಕರೆ ಮಾಡಿ.",
    unknown: "ಈ ಸಂಖ್ಯೆ ಯಾವುದೇ ಡಿಸ್ಚಾರ್ಜ್‌ಗೆ ಜೋಡಣೆಯಾಗಿಲ್ಲ. ವಾರ್ಡ್ ಡೆಸ್ಕ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಕಾರ್ಡ್ ಪಡೆಯಿರಿ.",
    notApproved: "ನಿಮ್ಮ ಆರೈಕೆ ಯೋಜನೆ ಸಿದ್ಧವಾಗುತ್ತಿದೆ. ಸಿದ್ಧವಾದ ತಕ್ಷಣ ಸಂದೇಶ ಕಳುಹಿಸುತ್ತೇವೆ.",
    voiceFailed: "ಕ್ಷಮಿಸಿ, ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ ಅಥವಾ ಬರೆದು ಕಳುಹಿಸಿ.",
  },
  "en-IN": {
    start: "Hello! This is {h} checking on you after discharge. Any fever? Any fluid or pus from the stitches? Pain from 0 to 10? You can reply with a voice note.",
    fever: "Any fever? Yes or no.",
    woundDischarge: "Any fluid or pus from the stitches? Yes or no.",
    pain: "How much pain, from 0 to 10?",
    green: "Thank you! Everything looks fine. Keep taking your medicines on time.",
    amber: "Thank you. The nurse will look at your answers and call if needed.",
    red: "The nurse will call you within 2 hours. For trouble breathing, heavy bleeding or fainting, call 108 now.",
    unknown: "This number isn't linked to a discharge. Please ask the ward desk for your card.",
    notApproved: "Your care plan is still being prepared at the hospital. We'll message you when it's ready.",
    voiceFailed: "Sorry, the voice note wasn't clear. Please say it again or type it.",
  },
};

export function agentText(lang: Language, key: AgentKey, hospital: string): string {
  return T[lang][key].replace("{h}", hospital);
}
