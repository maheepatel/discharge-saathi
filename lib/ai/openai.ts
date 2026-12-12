import { z } from "zod";

// OpenAI Chat Completions with strict JSON-schema output, over plain fetch
// (no SDK dependency). Never throws: every failure is a typed reason, so the
// caller can fall back to a safe empty draft (D1: never a guess).

const URL_CHAT = "https://api.openai.com/v1/chat/completions";

export type OpenAIContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } }
  | { type: "file"; file: { filename: string; file_data: string } };

export type StructuredFailure = "refusal" | "truncated" | "invalid" | "api_error" | "rate_limited";
export type StructuredResult<T> =
  | { ok: true; data: T; usage: { input: number; output: number } }
  | { ok: false; reason: StructuredFailure; status?: number };

/** Zod → the JSON Schema subset OpenAI strict mode accepts. */
export function toStrictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { target: "draft-7", io: "output" }) as Record<string, unknown>;
  delete json.$schema;
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const o = node as Record<string, unknown>;
    // Zod adds safe-integer bounds to every int; they add nothing and some models reject them.
    if (o.minimum === Number.MIN_SAFE_INTEGER) delete o.minimum;
    if (o.maximum === Number.MAX_SAFE_INTEGER) delete o.maximum;
    if (o.type === "object" && o.properties) {
      o.additionalProperties = false;
      o.required = Object.keys(o.properties as object);
    }
    Object.values(o).forEach(walk);
  };
  walk(json);
  return json;
}

const ResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullable().optional(),
        message: z.object({ content: z.string().nullable().optional(), refusal: z.string().nullable().optional() }),
      }),
    )
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).optional(),
});

export type ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high";

/**
 * The quickest setting is "minimal" on gpt-5 / gpt-5-mini but "none" on
 * gpt-5.1 and later (which reject "minimal" with a 400). Map between them so
 * a model change in OPENAI_MODEL never breaks extraction.
 */
export function effortFor(model: string, effort: ReasoningEffort): ReasoningEffort {
  const newer = /^gpt-5\.\d/.test(model);
  if (newer && effort === "minimal") return "none";
  if (!newer && effort === "none") return "minimal";
  return effort;
}

export async function openaiStructured<S extends z.ZodType>(opts: {
  apiKey: string;
  model: string;
  name: string;
  schema: S;
  system: string;
  user: OpenAIContentPart[];
  maxTokens: number;
  timeoutMs: number;
  reasoningEffort?: ReasoningEffort;
  fetchImpl?: typeof fetch;
  /** Another OpenAI-compatible endpoint (Groq). OpenAI-only fields are left out for it. */
  baseUrl?: string;
}): Promise<StructuredResult<z.infer<S>>> {
  const f = opts.fetchImpl ?? fetch;
  const openai = !opts.baseUrl;
  let res: Response;
  try {
    res = await f(opts.baseUrl ?? URL_CHAT, {
      method: "POST",
      headers: { authorization: `Bearer ${opts.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: opts.model,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: opts.name, strict: true, schema: toStrictJsonSchema(opts.schema) },
        },
        max_completion_tokens: opts.maxTokens,
        // Only reasoning models (gpt-5*, o*) accept this; others would reject it.
        ...(opts.reasoningEffort && /^(gpt-5|o\d)/.test(opts.model) ? { reasoning_effort: effortFor(opts.model, opts.reasoningEffort) } : {}),
        // Don't keep our prompts on OpenAI's side beyond their default retention.
        ...(openai ? { store: false } : {}),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
  } catch {
    return { ok: false, reason: "api_error" };
  }

  if (res.status === 429) return { ok: false, reason: "rate_limited", status: 429 };
  if (!res.ok) return { ok: false, reason: "api_error", status: res.status };

  const body = ResponseSchema.safeParse(await res.json().catch(() => null));
  if (!body.success) return { ok: false, reason: "invalid" };
  const choice = body.data.choices[0]!;
  if (choice.message.refusal) return { ok: false, reason: "refusal" };
  if (choice.finish_reason === "length") return { ok: false, reason: "truncated" };
  if (choice.finish_reason === "content_filter") return { ok: false, reason: "refusal" };

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(choice.message.content ?? "");
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const data = opts.schema.safeParse(parsedJson);
  if (!data.success) return { ok: false, reason: "invalid" };
  return {
    ok: true,
    data: data.data,
    usage: { input: body.data.usage?.prompt_tokens ?? 0, output: body.data.usage?.completion_tokens ?? 0 },
  };
}
