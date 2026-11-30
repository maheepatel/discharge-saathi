import { z } from "zod";
import { HttpError } from "@/lib/http/errors";

const DEFAULT_MAX_BYTES = 64 * 1024;

function assertStrict(schema: z.ZodType): void {
  if (schema instanceof z.ZodObject) {
    const catchall = schema.def.catchall;
    if (!catchall || catchall._zod.def.type !== "never") {
      // A programming error, not a client error: fail loudly in dev and CI.
      throw new Error("parseJsonBody needs a .strict() object schema");
    }
  }
}

// Reads the body stream and stops as soon as it passes the cap, so a huge or
// chunked body (no content-length) is never buffered whole.
async function readCapped(req: Request, maxBytes: number): Promise<string> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "Request body is too large.");
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    buf.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(buf);
}

// Reads a JSON body with a size cap and validates it against a strict Zod
// schema. Error details carry field paths and messages, never the values sent.
export async function parseJsonBody<S extends z.ZodType>(
  req: Request,
  schema: S,
  opts: { maxBytes?: number } = {},
): Promise<z.infer<S>> {
  assertStrict(schema);
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;

  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Send JSON (content-type: application/json).");
  }
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, "Request body is too large.");
  }

  const raw = await readCapped(req, maxBytes);

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Request body is not valid JSON.");
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => ({
      path: i.path.map(String).join(".") || "(root)",
      // Zod messages describe the expected shape; strip anything quoted in case
      // a message ever echoes input.
      message: i.message.replace(/"[^"]*"/g, '"…"'),
    }));
    throw new HttpError(400, "Request body is invalid.", details);
  }
  return parsed.data;
}
