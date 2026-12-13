import { normalizeText } from "@/lib/text/normalize";

// Words that make a reply red immediately, before any model call.
// Deliberately over-sensitive: a false alarm costs one nurse call; a miss can cost a life.
// Covers Hindi (Latin and Devanagari), Tamil (Latin and Tamil script),
// Kannada (Latin and Kannada script) and English.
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
  "ಉಸಿರಾಡಲು ಕಷ್ಟ",
  "ಉಸಿರು ಕಟ್ಟುತ್ತಿದೆ",
  "ಉಸಿರು ಕಟ್ಟು",
  "usiru kattu",
  "usiradalu kashta",
  "usiru kashta",
  "moochu vida mudiyavillai",
  "can't breathe",
  "cannot breathe",
  "breathless",
  // fainting / unconscious
  "behosh",
  "बेहोश",
  "mayakkam",
  "மயக்கம்",
  "ಪ್ರಜ್ಞೆ ತಪ್ಪಿ",
  "ಮೂರ್ಛೆ",
  "prajne tappi",
  "prajne illa",
  "murchhe",
  "unconscious",
  "fainted",
  // heavy bleeding
  "bahut khoon",
  "zyada khoon",
  "बहुत खून",
  "neraya ratham",
  "நிறைய ரத்தம்",
  "ತುಂಬಾ ರಕ್ತ",
  "ಜಾಸ್ತಿ ರಕ್ತ",
  "tumba rakta",
  "jasti rakta",
  "neraya raththam",
  "khoon ki ulti",
  "heavy bleeding",
  // chest pain
  "seene mein dard",
  "seene me dard",
  "सीने में दर्द",
  "nenju vali",
  "நெஞ்சு வலி",
  "ಎದೆ ನೋವು",
  "ede novu",
  "chest pain",
  // fits
  "daura",
  "दौरा",
  "fits",
  "seizure",
  "ಫಿಟ್ಸ್",
].map(normalizeText);

// "No / not" words. In Hindi, Tamil and Kannada the "not" comes AFTER the
// symptom ("behosh nahi hua", "bleeding illa", "ede novu illa"); in English
// it comes BEFORE ("no chest pain"). A match is dropped only when one of these
// sits right next to the phrase, so "behosh ho gayi, nahi uth rahi" stays red.
// When in doubt it stays red: a false alarm costs one call, a miss can cost a life.
const NEG_AFTER = new Set(
  ["nahi", "nahin", "nai", "nhi", "नहीं", "नही", "illa", "illai", "ille", "illa", "இல்லை", "இல்ல", "ಇಲ್ಲ", "ಇಲ್ಲಾ", "ಇಲ್ಲಿಲ್ಲ", "no", "not", "band", "बंद", "ruk", "रुक"].map(normalizeText),
);
const FILLER = new Set(["hai", "hain", "ho", "hua", "hui", "tha", "thi", "koi", "kuch", "bhi", "है", "हुआ", "हुई", "भी", "koncham", "is", "was", "at", "all", "ide", "ಇದೆ"].map(normalizeText));
const NEG_BEFORE = new Set(["no", "not", "without", "never", "denies", "nor"]);

function negated(tokens: readonly string[], start: number, len: number): boolean {
  // After: skip up to 2 filler words, then a "not" word.
  for (let i = start + len, seen = 0; i < tokens.length && seen < 3; i += 1, seen += 1) {
    const t = tokens[i]!;
    if (NEG_AFTER.has(t)) return true;
    if (!FILLER.has(t)) break;
  }
  // Before (English): "no chest pain", "not breathless", "no heavy bleeding".
  for (let i = start - 1; i >= Math.max(0, start - 2); i -= 1) {
    const t = tokens[i]!;
    if (NEG_BEFORE.has(t)) return true;
    if (t === "but" || t === "and") break;
  }
  return false;
}

function findAll(tokens: readonly string[], phrase: readonly string[]): number[] {
  const at: number[] = [];
  for (let i = 0; i + phrase.length <= tokens.length; i += 1) {
    let ok = true;
    for (let j = 0; j < phrase.length; j += 1) {
      const tok = tokens[i + j]!;
      // Last word may carry a suffix ("fainted" vs "faint", Tamil/Kannada endings).
      if (j === phrase.length - 1 ? !tok.startsWith(phrase[j]!) : tok !== phrase[j]) {
        ok = false;
        break;
      }
    }
    if (ok) at.push(i);
  }
  return at;
}

export function detectEmergency(transcript: string): { emergency: boolean; matched: string[] } {
  const tokens = normalizeText(transcript).split(" ").filter(Boolean);
  const matched = EMERGENCY_PHRASES.filter((phrase) => {
    const words = phrase.split(" ");
    // Any one mention that isn't negated is enough.
    return findAll(tokens, words).some((i) => !negated(tokens, i, words.length));
  });
  return { emergency: matched.length > 0, matched };
}
