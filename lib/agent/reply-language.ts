import type { Language } from "@/lib/config/constants";

// Answer in the language the family just used. A family set to Hindi may ask
// one thing in Kannada (or switch because a Kannada word was unclear): the
// reply follows them, and becomes their language from then on.
//
// Order of evidence: the script they typed or the STT produced (Devanagari,
// Tamil, Kannada), then the language Sarvam heard, then common words in
// Latin-letter Hindi, Tamil, Kannada and English. Too little evidence = no change.

const SCRIPT: Array<[RegExp, Language]> = [
  [/[ऀ-ॿ]/g, "hi-IN"],
  [/[஀-௿]/g, "ta-IN"],
  [/[ಀ-೿]/g, "kn-IN"],
];

const WORDS: Record<Language, ReadonlySet<string>> = {
  "hi-IN": new Set(["hai", "hain", "nahi", "nahin", "kya", "kab", "kaise", "kyun", "mujhe", "mera", "meri", "hum", "aap", "dawa", "dawai", "kitni", "khana", "kar", "sakte", "sakti", "lena", "leni", "abhi", "bukhar", "dard", "theek", "bahut", "thoda", "pani", "ji"]),
  "ta-IN": new Set(["enna", "eppadi", "eppo", "irukku", "illai", "illa", "vendum", "venuma", "romba", "saapadu", "sapdalama", "marunthu", "maathirai", "kaichal", "vali", "naan", "enaku", "enakku", "seri", "konjam", "paravala", "aagum"]),
  "kn-IN": new Set(["yenu", "enu", "hege", "yaavaga", "ide", "illa", "beku", "beda", "nanage", "nange", "naanu", "swalpa", "tumba", "oota", "maatre", "jvara", "jwara", "novu", "madbahuda", "maadbahuda", "sari", "gottilla", "aagide", "hogide", "barutte"]),
  "en-IN": new Set(["the", "is", "are", "can", "what", "when", "how", "should", "my", "i", "do", "does", "have", "eat", "take", "tablet", "after", "before", "please", "much", "will", "which", "why"]),
};

/** Which of our languages this message is in, or null when unsure. */
export function languageOfText(text: string, heard: Language | null = null): Language | null {
  // 1) Script: three or more letters of an Indian script decide it.
  let best: Language | null = null;
  let bestCount = 0;
  for (const [re, lang] of SCRIPT) {
    const n = text.match(re)?.length ?? 0;
    if (n > bestCount) [best, bestCount] = [lang, n];
  }
  if (best && bestCount >= 3) return best;
  // 2) What Sarvam heard in the voice note.
  if (heard) return heard;
  // 3) Latin letters: count common words; need 2+ and a clear lead.
  const words = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const score = (l: Language) => words.filter((w) => WORDS[l].has(w)).length;
  const ranked = (Object.keys(WORDS) as Language[]).map((l) => [l, score(l)] as const).sort((a, b) => b[1] - a[1]);
  const [top, second] = ranked;
  if (!top || top[1] < 2 || top[1] - (second?.[1] ?? 0) < 1) return null;
  // English needs more: short replies like "no fever pain 2" stay in the chat language.
  if (top[0] === "en-IN" && top[1] < 3) return null;
  return top[0];
}

/** The language to reply in this turn: the message's own, else the saved one. */
export function replyLanguage(text: string, saved: Language, heard: Language | null = null): Language {
  return languageOfText(text, heard) ?? saved;
}

const SWITCHED: Record<Language, string> = {
  "hi-IN": "(अब हिंदी में जवाब दे रहे हैं। बदलने के लिए LANGUAGE भेजें।)",
  "ta-IN": "(இனி தமிழில் பதில் சொல்கிறோம். மாற்ற LANGUAGE அனுப்பவும்.)",
  "kn-IN": "(ಈಗ ಕನ್ನಡದಲ್ಲಿ ಉತ್ತರಿಸುತ್ತಿದ್ದೇವೆ. ಬದಲಿಸಲು LANGUAGE ಕಳುಹಿಸಿ.)",
  "en-IN": "(Replying in English now. Send LANGUAGE to change.)",
};
export const switchedNote = (lang: Language) => SWITCHED[lang];
