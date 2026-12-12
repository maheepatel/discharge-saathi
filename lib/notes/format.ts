import "server-only";
import { createQuota } from "@/lib/ai/quota";
import { structuredText, textModelAvailable } from "@/lib/ai/structured";
import { env } from "@/lib/config/env";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { cleanReport, fallbackReport, NOTE_PROMPT, NurseReportSchema, type NurseReport } from "@/lib/notes/report";

const quota = createQuota(env.AI_DAILY_CALL_LIMIT);

/** Dictated note -> draft report. Falls back to a code-only layout (every sentence kept) when no model is available. */
export async function formatNurseNote(rawInput: string, hospitalId: string, requestId: string): Promise<{ report: NurseReport; engine: string }> {
  const raw = stripAadhaar(rawInput); // ID numbers never go to a model
  if (env.DEMO_MODE || !textModelAvailable() || !quota.take(hospitalId)) return { report: fallbackReport(raw), engine: "rules" };
  const r = await structuredText({
    requestId,
    name: "nurse_report",
    schema: NurseReportSchema,
    system: NOTE_PROMPT,
    user: [{ type: "text", text: `<note>\n${raw.replace(/<\/?note>/gi, "")}\n</note>` }],
    maxTokens: 3000,
    timeoutMs: 30_000,
    reasoningEffort: "minimal",
  });
  if (!r.ok) return { report: fallbackReport(raw), engine: "rules" };
  return { report: cleanReport(r.data), engine: r.engine ?? "ai" };
}
