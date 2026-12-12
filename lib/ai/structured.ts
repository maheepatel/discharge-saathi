import type { z } from "zod";
import { env } from "@/lib/config/env";
import { openaiStructured, type OpenAIContentPart, type ReasoningEffort, type StructuredResult } from "@/lib/ai/openai";
import { log } from "@/lib/log";

// Text tasks (check-in replies, appointment requests, nurse notes, dictation)
// with a backup: OpenAI first; if it is down, rate-limited or not configured,
// Groq (OpenAI-compatible API, strict JSON schema on gpt-oss models,
// console.groq.com/docs/structured-outputs). Photos and PDFs never go to Groq.
// Same rule for both: the model only fills fields; code decides.

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export type Engine = "openai" | "groq";

export function textModelAvailable(): boolean {
  return Boolean(env.OPENAI_API_KEY || env.GROQ_API_KEY);
}

export async function structuredText<S extends z.ZodType>(opts: {
  name: string;
  schema: S;
  system: string;
  user: OpenAIContentPart[];
  maxTokens: number;
  timeoutMs: number;
  reasoningEffort?: ReasoningEffort;
  requestId: string;
  fetchImpl?: typeof fetch;
}): Promise<StructuredResult<z.infer<S>> & { engine?: Engine }> {
  const base = { name: opts.name, schema: opts.schema, system: opts.system, user: opts.user, maxTokens: opts.maxTokens, timeoutMs: opts.timeoutMs, ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}) };
  let first: StructuredResult<z.infer<S>> | null = null;
  if (env.OPENAI_API_KEY) {
    first = await openaiStructured({ ...base, apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL, ...(opts.reasoningEffort ? { reasoningEffort: opts.reasoningEffort } : {}) });
    if (first.ok) return { ...first, engine: "openai" };
    // Only an outage moves to the backup; a refusal or bad output would just repeat.
    if (first.reason !== "api_error" && first.reason !== "rate_limited") return first;
  }
  if (!env.GROQ_API_KEY) return first ?? { ok: false, reason: "api_error" };
  if (first) log.warn("llm_fallback_groq", { requestId: opts.requestId, task: opts.name, reason: first.reason });
  const r = await openaiStructured({ ...base, apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL, baseUrl: GROQ_URL });
  if (!r.ok) log.error("llm_groq_failed", { requestId: opts.requestId, task: opts.name, reason: r.reason, status: r.status ?? 0 });
  return r.ok ? { ...r, engine: "groq" } : r;
}
