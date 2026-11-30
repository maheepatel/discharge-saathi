import { describe, expect, it } from "vitest";
import { z } from "zod";
import { openaiStructured, toStrictJsonSchema } from "@/lib/ai/openai";

const S = z.object({
  name: z.string(),
  days: z.number().int().nullable(),
  items: z.array(z.object({ a: z.string() })),
});

const reply = (content: unknown, extra: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content), refusal: null }, ...extra }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }),
    { status: 200 },
  );

function run(res: Response | (() => Promise<Response>)) {
  let sent: Record<string, unknown> | undefined;
  const fetchImpl = (async (_u: string, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return typeof res === "function" ? res() : res;
  }) as unknown as typeof fetch;
  const p = openaiStructured({
    apiKey: "k",
    model: "m",
    name: "t",
    schema: S,
    system: "s",
    user: [{ type: "text", text: "u" }],
    maxTokens: 100,
    timeoutMs: 1000,
    fetchImpl,
  });
  return { p, sent: () => sent };
}

describe("toStrictJsonSchema", () => {
  it("makes every object strict and every key required, with no $schema or int bounds", () => {
    const js = JSON.stringify(toStrictJsonSchema(S));
    expect(js).not.toContain("$schema");
    expect(js).not.toContain("9007199254740991");
    expect(js.match(/"additionalProperties":false/g)?.length).toBe(2);
  });
});

describe("openaiStructured", () => {
  it("returns validated data and usage, and sends a strict json_schema request", async () => {
    const r = run(reply({ name: "x", days: null, items: [] }));
    expect(await r.p).toEqual({ ok: true, data: { name: "x", days: null, items: [] }, usage: { input: 10, output: 5 } });
    const sent = r.sent()!;
    expect(sent.response_format).toMatchObject({ type: "json_schema", json_schema: { strict: true, name: "t" } });
    expect(sent.max_completion_tokens).toBe(100);
    expect(sent.store).toBe(false);
    expect(sent.reasoning_effort).toBeUndefined(); // model "m" is not a reasoning model
  });

  it("treats a refusal as a refusal, never as data", async () => {
    const res = new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: null, refusal: "no" } }] }));
    expect(await run(res).p).toEqual({ ok: false, reason: "refusal" });
  });

  it("treats a length cut-off as truncated", async () => {
    expect(await run(reply({ name: "x", days: 1, items: [] }, { finish_reason: "length" })).p).toEqual({ ok: false, reason: "truncated" });
  });

  it("rejects output that does not match the schema", async () => {
    expect(await run(reply({ name: 5 })).p).toEqual({ ok: false, reason: "invalid" });
  });

  it("maps 429 and 5xx, and never throws on network errors", async () => {
    expect(await run(new Response("", { status: 429 })).p).toMatchObject({ ok: false, reason: "rate_limited" });
    expect(await run(new Response("", { status: 503 })).p).toMatchObject({ ok: false, reason: "api_error", status: 503 });
    expect(await run(async () => { throw new TypeError("net"); }).p).toEqual({ ok: false, reason: "api_error" });
  });
});
