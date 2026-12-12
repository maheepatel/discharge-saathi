import { normalizeText } from "@/lib/text/normalize";

// Words that make a reply red immediately, before any model call.
// Deliberately over-sensitive: a false alarm costs one nurse call; a miss can cost a life.
// Covers Hindi (Latin & Devanagari), Tamil (Latin & Tamil script), Kannada (Latin & Kannada script) and English.
// Phrases, not single words, where a single word is common in harmless replies
// (e.g. "saans" alone also appears in "saans theek hai").
const EMERGENCY_PHRASES: readonly string[] = [
  // breathing
  "saans nahi",
  "saans lene mein dikkat",
  "saans lene me dikkat",
  "saans phool",
  "सांस नहीं",
  "सांस लेने में दिक्कत",
  "moochu vida mudiyala",
  "moochu thinaral",
  "மூச்சு விட முடியல",
  "மூச்சுத் திணறல்",
  "usiraata tondare",
  "usiru aaduthilla",
  "ಉಸಿರಾಟದ ತೊಂದರೆ",
  "ಉಸಿರು ಆಡುತ್ತಿಲ್ಲ",
  "can't breathe",
  "cannot breathe",
  "breathless",
  // fainting / unconscious
  "behosh",
  "बेहोश",
  "mayakkam",
  "மயக்கம்",
  "prajne tappide",
  "moorche",
  "ಪ್ರಜ್ಞೆ ತಪ್ಪಿದೆ",
  "ಮೂರ್ಛೆ",
  "unconscious",
  "fainted",
  // heavy bleeding
  "bahut khoon",
  "zyada khoon",
  "बहुत खून",
  "neraya ratham",
  "நிறைய ரத்தம்",
  "hechhu rakta",
  "tumba rakta",
  "ಹೆಚ್ಚು ರಕ್ತ",
  "ತುಂಬಾ ರಕ್ತ",
  "heavy bleeding",
  // chest pain
  "seene mein dard",
  "seene me dard",
  "सीने में दर्द",
  "nenju vali",
  "நெஞ்சு வலி",
  "ede novu",
  "ಎದೆ ನೋವು",
  "chest pain",
  // fits
  "daura",
  "दौरा",
  "ಸೆಳೆತ",
  "fits",
  "seizure",
].map(normalizeText);

export function detectEmergency(transcript: string): { emergency: boolean; matched: string[] } {
  const text = ` ${normalizeText(transcript)} `;
  const matched = EMERGENCY_PHRASES.filter((phrase) => text.includes(` ${phrase} `) || text.includes(` ${phrase}`));
  return { emergency: matched.length > 0, matched };
}
