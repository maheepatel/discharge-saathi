import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { HttpError, errorResponse, withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { createRateLimiter } from "@/lib/http/rate-limit";
import { clientIp } from "@/lib/http/client-ip";

const Body = z.object({ name: z.string().min(1), age: z.number().int() }).strict();

function jsonRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

async function statusOf(p: Promise<unknown>): Promise<number> {
  try {
    await p;
    return 0;
  } catch (e) {
    return e instanceof HttpError ? e.status : -1;
  }
}

describe("parseJsonBody", () => {
  it("returns parsed data for a valid body", async () => {
    await expect(parseJsonBody(jsonRequest('{"name":"a","age":3}'), Body)).resolves.toEqual({ name: "a", age: 3 });
  });

  it("rejects unknown keys (strict)", async () => {
    expect(await statusOf(parseJsonBody(jsonRequest('{"name":"a","age":3,"role":"admin"}'), Body))).toBe(400);
  });

  it("refuses a non-strict object schema outright", async () => {
    const loose = z.object({ name: z.string() });
    await expect(parseJsonBody(jsonRequest('{"name":"a"}'), loose)).rejects.toThrow(/strict/);
  });

  it("rejects malformed JSON with 400", async () => {
    expect(await statusOf(parseJsonBody(jsonRequest("{nope"), Body))).toBe(400);
  });

  it("rejects the wrong content type with 415", async () => {
    expect(await statusOf(parseJsonBody(jsonRequest("{}", { "content-type": "text/plain" }), Body))).toBe(415);
  });

  it("rejects a body over the size cap with 413, by declared or actual size", async () => {
    const big = JSON.stringify({ name: "x".repeat(200), age: 1 });
    expect(await statusOf(parseJsonBody(jsonRequest(big), Body, { maxBytes: 100 }))).toBe(413);
    expect(
      await statusOf(parseJsonBody(jsonRequest("{}", { "content-length": "999999" }), Body, { maxBytes: 100 })),
    ).toBe(413);
  });

  it("stops reading a chunked body with no content-length once past the cap", async () => {
    let pulled = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new TextEncoder().encode("x".repeat(50)));
        if (pulled > 1000) controller.close();
      },
    });
    const req = new Request("http://localhost/api/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect(await statusOf(parseJsonBody(req, Body, { maxBytes: 100 }))).toBe(413);
    expect(pulled).toBeLessThan(10);
  });

  it("reports field paths but never echoes submitted values", async () => {
    try {
      await parseJsonBody(jsonRequest('{"name":"+919876543210","age":"secret"}'), Body);
      expect.unreachable();
    } catch (e) {
      const err = e as HttpError;
      expect(JSON.stringify(err.details)).toContain("age");
      expect(JSON.stringify(err.details)).not.toContain("secret");
      expect(JSON.stringify(err.details)).not.toContain("9876543210");
    }
  });
});

describe("errorResponse / withRoute", () => {
  it("passes an HttpError's status and public message through", async () => {
    const res = errorResponse(new HttpError(403, "Not allowed"), "req-1");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Not allowed", requestId: "req-1" });
  });

  it("hides the message of an unexpected error behind a generic 500", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = errorResponse(new Error("db password is hunter2 for +919876543210"), "req-2");
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string; requestId: string };
    expect(body.requestId).toBe("req-2");
    expect(body.error).not.toContain("hunter2");
    const logged = spy.mock.calls.flat().join(" ");
    expect(logged).not.toContain("9876543210");
    spy.mockRestore();
  });

  it("wraps a handler: adds x-request-id and converts throws", async () => {
    const ok = withRoute(async () => Response.json({ ok: true }));
    const okRes = await ok(new Request("http://localhost/"), undefined);
    expect(okRes.headers.get("x-request-id")).toMatch(/[0-9a-f-]{36}/);

    const boom = withRoute(async () => {
      throw new HttpError(401, "Sign in required");
    });
    const res = await boom(new Request("http://localhost/"), undefined);
    expect(res.status).toBe(401);
    const body = (await res.json()) as { requestId: string };
    expect(body.requestId).toBe(res.headers.get("x-request-id"));
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit in a window, then blocks with retryAfter", () => {
    const rl = createRateLimiter();
    const opts = { limit: 3, windowMs: 1000 };
    expect(rl.check("k", opts, 0).ok).toBe(true);
    expect(rl.check("k", opts, 10).ok).toBe(true);
    expect(rl.check("k", opts, 20).ok).toBe(true);
    const blocked = rl.check("k", opts, 30);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(970);
  });

  it("resets after the window and keeps keys separate", () => {
    const rl = createRateLimiter();
    const opts = { limit: 1, windowMs: 1000 };
    expect(rl.check("a", opts, 0).ok).toBe(true);
    expect(rl.check("b", opts, 0).ok).toBe(true);
    expect(rl.check("a", opts, 500).ok).toBe(false);
    expect(rl.check("a", opts, 1000).ok).toBe(true);
  });

  it("enforce() throws a 429 HttpError when over the limit", () => {
    const rl = createRateLimiter();
    rl.enforce("x", { limit: 1, windowMs: 1000 }, 0);
    expect(() => rl.enforce("x", { limit: 1, windowMs: 1000 }, 1)).toThrow(HttpError);
  });

  it("does not grow without bound", () => {
    const rl = createRateLimiter({ maxKeys: 100 });
    for (let i = 0; i < 1000; i++) rl.check(`k${i}`, { limit: 1, windowMs: 1000 }, i);
    expect(rl.size()).toBeLessThanOrEqual(100);
  });
});

describe("clientIp", () => {
  it("takes the first x-forwarded-for entry", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
  });
  it("falls back to x-real-ip, then 'unknown'", () => {
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
