import type { Language } from "@/lib/config/constants";

// Which speech-to-text provider handles a given reply.
// Wispr Flow's API (if we have access) for Hindi, which Flow auto-detects.
// Sarvam for Tamil and everything else, and as the fallback when Wispr fails.

export type SttProvider = "wispr" | "sarvam";

const WISPR_LANGUAGES: ReadonlySet<Language> = new Set<Language>(["hi-IN"]);

export function chooseSttProvider(
  lang: Language,
  opts: { wisprAvailable: boolean; previousFailure?: SttProvider },
): SttProvider {
  if (opts.previousFailure === "wispr") return "sarvam";
  if (opts.wisprAvailable && WISPR_LANGUAGES.has(lang)) return "wispr";
  return "sarvam";
}
