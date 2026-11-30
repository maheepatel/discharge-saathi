import { describe, expect, it } from "vitest";
import { blocksToText, sarvamParse } from "@/lib/ocr/sarvam-vision";

type Call = { url: string; init?: RequestInit };

function fakeFetch(script: Array<(c: Call) => Response>) {
  const calls: Call[] = [];
  const impl = async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    const step = script[calls.length - 1];
    if (!step) throw new Error(`unexpected call ${calls.length}: ${call.url}`);
    return step(call);
  };
  return { impl: impl as typeof fetch, calls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const results = {
  documents: [
    {
      pages: [
        {
          page_num: 1,
          blocks: [
            { text: "Tab Paracetamol 500 mg TDS", reading_order: 2 },
            { text: "DISCHARGE SUMMARY", reading_order: 1 },
          ],
        },
        { page_num: 2, blocks: [{ text: "Review on 2026-12-07", reading_order: 1 }] },
      ],
    },
  ],
};
const noSleep = async () => {};
const file = { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg", fileName: "scan.jpg" };

describe("sarvamParse", () => {
  it("submits, polls to completed, and returns page text in reading order", async () => {
    const f = fakeFetch([
      () => json({ job_id: "j1", status: "pending" }, 201),
      () => json({ status: "running" }),
      () => json({ status: "completed" }),
      () => json(results),
    ]);
    const r = await sarvamParse(file, { apiKey: "k", language: "en-IN", fetchImpl: f.impl, sleep: noSleep });
    expect(r).toEqual({ ok: true, text: "DISCHARGE SUMMARY\nTab Paracetamol 500 mg TDS\n\nReview on 2026-12-07", partial: false });
    expect(f.calls[0]!.url).toBe("https://api.sarvam.ai/doc-ai/v1/job/parse");
    expect((f.calls[0]!.init?.headers as Record<string, string>)["api-subscription-key"]).toBe("k");
    const body = f.calls[0]!.init?.body as FormData;
    expect(body.get("output_format")).toBe("md");
    expect(body.get("language")).toBe("en-IN");
    expect(f.calls[1]!.url).toBe("https://api.sarvam.ai/doc-ai/v1/job/j1/status");
    expect(f.calls[3]!.url).toBe("https://api.sarvam.ai/doc-ai/v1/job/j1/results");
  });

  it("marks partially_completed as partial but still returns text", async () => {
    const f = fakeFetch([() => json({ job_id: "j1" }, 201), () => json({ status: "partially_completed" }), () => json(results)]);
    const r = await sarvamParse(file, { apiKey: "k", language: "en-IN", fetchImpl: f.impl, sleep: noSleep });
    expect(r.ok && r.partial).toBe(true);
  });

  it("stops at the time cap", async () => {
    let t = 0;
    const f = fakeFetch([() => json({ job_id: "j1" }, 201), ...Array.from({ length: 50 }, () => () => json({ status: "running" }))]);
    const r = await sarvamParse(file, {
      apiKey: "k",
      language: "en-IN",
      fetchImpl: f.impl,
      sleep: async (ms) => {
        t += ms;
      },
      now: () => t,
      timeoutMs: 10_000,
    });
    expect(r).toEqual({ ok: false, reason: "timeout" });
  });

  it.each(["failed", "rejected"])("returns api_error when the job is %s", async (status) => {
    const f = fakeFetch([() => json({ job_id: "j1" }, 201), () => json({ status })]);
    const r = await sarvamParse(file, { apiKey: "k", language: "en-IN", fetchImpl: f.impl, sleep: noSleep });
    expect(r).toEqual({ ok: false, reason: "api_error" });
  });

  it("returns api_error on a 4xx/5xx submit, without throwing", async () => {
    const f = fakeFetch([() => new Response("nope", { status: 500 })]);
    const r = await sarvamParse(file, { apiKey: "k", language: "en-IN", fetchImpl: f.impl, sleep: noSleep });
    expect(r).toEqual({ ok: false, reason: "api_error" });
  });

  it("returns empty when no text comes back", async () => {
    const f = fakeFetch([
      () => json({ job_id: "j1" }, 201),
      () => json({ status: "completed" }),
      () => json({ documents: [{ pages: [{ blocks: [] }] }] }),
    ]);
    const r = await sarvamParse(file, { apiKey: "k", language: "en-IN", fetchImpl: f.impl, sleep: noSleep });
    expect(r).toEqual({ ok: false, reason: "empty" });
  });

  it("returns api_error when fetch itself throws", async () => {
    const r = await sarvamParse(file, {
      apiKey: "k",
      language: "en-IN",
      fetchImpl: (async () => {
        throw new TypeError("network");
      }) as typeof fetch,
      sleep: noSleep,
    });
    expect(r).toEqual({ ok: false, reason: "api_error" });
  });
});

describe("blocksToText", () => {
  it("turns HTML tables into plain rows", () => {
    const t = blocksToText({
      documents: [{ pages: [{ blocks: [{ text: "<table><tr><td>Iron</td><td>OD</td></tr></table>", reading_order: 1 }] }] }],
    });
    expect(t).toBe("Iron | OD");
  });
});
