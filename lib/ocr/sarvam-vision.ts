import { z } from "zod";

// Sarvam Document AI (Sarvam Vision) Parse, over plain REST (D8).
//   POST /doc-ai/v1/job/parse   multipart: file, language, output_format
//   GET  /doc-ai/v1/job/{id}/status   pending | running | completed | partially_completed | failed | rejected
//   GET  /doc-ai/v1/job/{id}/results  JSON: documents[].pages[].blocks[] {text, reading_order}
// Never throws: every failure becomes { ok: false, reason } so intake can fall
// back to Claude vision. Pure apart from the injected fetch, for testing.

const BASE = "https://api.sarvam.ai/doc-ai/v1";

export type OcrLanguage = "en-IN" | "hi-IN" | "ta-IN" | "kn-IN";
export type OcrResult = { ok: true; text: string; partial: boolean } | { ok: false; reason: "timeout" | "api_error" | "empty" };

const SubmitSchema = z.object({ job_id: z.string().min(1) });
const StatusSchema = z.object({ status: z.string() });
const ResultsSchema = z.object({
  documents: z.array(
    z.object({
      pages: z.array(
        z.object({
          blocks: z.array(z.object({ text: z.string().nullable().optional(), reading_order: z.number().optional() })),
        }),
      ),
    }),
  ),
});
export type ParseResults = z.infer<typeof ResultsSchema>;

/** Page text in reading order. Tables (returned as HTML) become "a | b" rows. */
export function blocksToText(results: ParseResults): string {
  const pages: string[] = [];
  for (const doc of results.documents) {
    for (const page of doc.pages) {
      const lines = [...page.blocks]
        .sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0))
        .map((b) => htmlToText(b.text ?? ""))
        .filter(Boolean);
      if (lines.length) pages.push(lines.join("\n"));
    }
  }
  return pages.join("\n\n").trim();
}

function htmlToText(s: string): string {
  return s
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, " | ")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

export async function sarvamParse(
  file: { bytes: Uint8Array; mediaType: string; fileName: string },
  opts: {
    apiKey: string;
    language: OcrLanguage;
    fetchImpl?: typeof fetch;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
    timeoutMs?: number;
    pollMs?: number;
  },
): Promise<OcrResult> {
  const f = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.timeoutMs ?? 60_000);
  const pollMs = opts.pollMs ?? 3_000;
  const headers = { "api-subscription-key": opts.apiKey };
  // Each request gets its own short timeout so one hung call can't eat the budget.
  const signal = () => AbortSignal.timeout(15_000);

  try {
    const form = new FormData();
    form.append("file", new Blob([file.bytes as BlobPart], { type: file.mediaType }), file.fileName);
    form.append("language", opts.language);
    form.append("output_format", "md");
    form.append("content_type", "mixed"); // printed + handwritten
    const submit = await f(`${BASE}/job/parse`, { method: "POST", headers, body: form, signal: signal() });
    if (!submit.ok) return { ok: false, reason: "api_error" };
    const job = SubmitSchema.safeParse(await submit.json());
    if (!job.success) return { ok: false, reason: "api_error" };
    const id = encodeURIComponent(job.data.job_id);

    let status = "pending";
    while (status === "pending" || status === "running") {
      if (now() >= deadline) return { ok: false, reason: "timeout" };
      const res = await f(`${BASE}/job/${id}/status`, { headers, signal: signal() });
      if (!res.ok) return { ok: false, reason: "api_error" };
      const parsed = StatusSchema.safeParse(await res.json());
      if (!parsed.success) return { ok: false, reason: "api_error" };
      status = parsed.data.status;
      if (status === "pending" || status === "running") await sleep(pollMs);
    }
    if (status !== "completed" && status !== "partially_completed") return { ok: false, reason: "api_error" };

    const res = await f(`${BASE}/job/${id}/results`, { headers, signal: signal() });
    if (!res.ok) return { ok: false, reason: "api_error" };
    const parsed = ResultsSchema.safeParse(await res.json());
    if (!parsed.success) return { ok: false, reason: "api_error" };
    const text = blocksToText(parsed.data);
    if (!text) return { ok: false, reason: "empty" };
    return { ok: true, text, partial: status === "partially_completed" };
  } catch {
    return { ok: false, reason: "api_error" };
  }
}
