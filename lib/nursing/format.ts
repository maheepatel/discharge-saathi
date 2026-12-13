import "server-only";
import { z } from "zod";
import { createQuota } from "@/lib/ai/quota";
import { structuredText, textModelAvailable } from "@/lib/ai/structured";
import { env } from "@/lib/config/env";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { extractByRules, mergeChecked, type Extracted } from "@/lib/nursing/extract";
import { allFields, type Template } from "@/lib/nursing/templates";

const quota = createQuota(env.AI_DAILY_CALL_LIMIT);

function prompt(t: Template): string {
  const lines = allFields(t).map((f) => {
    if (f.kind === "choice") return `- ${f.key} (${f.label}): exactly one of ${f.options!.map((o) => JSON.stringify(o.label)).join(", ")}`;
    if (f.kind === "bp") return `- ${f.key} (${f.label}): "systolic/diastolic", e.g. "120/80"`;
    if (f.kind === "number") return `- ${f.key} (${f.label}${f.unit ? `, ${f.unit}` : ""}): the number only${f.key === "temp" ? ' with "F" or "C"' : ""}`;
    return `- ${f.key} (${f.label}): short clinical words from the note`;
  });
  return `You fill a nurse's "${t.title}" form from what the nurse dictated (English, Hindi or Hinglish; medical abbreviations are common).
Rules: fill a field ONLY with what the nurse said. Never guess, never add advice, never add normal values that were not said. Use null for anything not said.
Convert spoken numbers to digits ("hundred and one" -> 101, "45 thousand" -> 45000, "1.2 lakh" -> 120000). Keep medicine names as said.
Put anything said that fits no field into "remarks" if that field exists.
Fields:
${lines.join("\n")}`;
}

/** Dictation -> filled form. Code-only when no model is available; a model's answer is always checked by code. */
export async function draftNurseReport(t: Template, rawInput: string, hospitalId: string, requestId: string): Promise<Extracted & { engine: string }> {
  const raw = stripAadhaar(rawInput);
  const rules = extractByRules(raw, t);
  if (env.DEMO_MODE || !textModelAvailable() || !quota.take(hospitalId)) return { ...rules, engine: "rules" };
  const schema = z.object(Object.fromEntries(allFields(t).map((f) => [f.key, z.string().max(2000).nullable()])));
  const r = await structuredText({
    requestId,
    name: `nurse_${t.id}`,
    schema,
    system: prompt(t),
    user: [{ type: "text", text: `<dictation>\n${raw.replace(/<\/?dictation>/gi, "")}\n</dictation>` }],
    maxTokens: 2500,
    timeoutMs: 30_000,
    reasoningEffort: "minimal",
  });
  if (!r.ok) return { ...rules, engine: "rules" };
  const model = Object.fromEntries(Object.entries(r.data as Record<string, string | null>).filter((e): e is [string, string] => typeof e[1] === "string"));
  return { ...mergeChecked(t, model, rules), engine: r.engine ?? "ai" };
}
