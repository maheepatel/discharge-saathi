import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config/env", () => ({ env: { DEMO_MODE: true, MESSAGING_PAUSED: false } }));

import {
  __resetInboundMemory,
  backoffMs,
  dedupeKeyOf,
  drainInbound,
  enqueue,
  MAX_ATTEMPTS,
  RetryLater,
  type Handler,
} from "@/lib/agent/inbound-queue";

const PHONE = "+919800000001";
let n = 0;
const msg = (text?: string, audioId?: string, from = PHONE) => ({ id: `wamid.${++n}`, fromE164: from, ...(text ? { text } : {}), ...(audioId ? { audioId } : {}) });

beforeEach(() => __resetInboundMemory());

describe("dedupeKeyOf", () => {
  it("groups greetings in several languages", () => {
    for (const t of ["Hi", "hii!!", "Hello", "namaste 🙏", "नमस्ते", "வணக்கம்", "ನಮಸ್ಕಾರ", "ok"]) expect(dedupeKeyOf({ text: t })).toBe("greet");
  });
  it("keys START by its code, case-insensitive", () => {
    expect(dedupeKeyOf({ text: "START abcd2345" })).toBe("start:ABCD2345");
  });
  it("never dedupes answers, voice notes or commands", () => {
    for (const t of ["haan bukhar hai", "no", "summary", "STOP", "hi, she has fever"]) expect(dedupeKeyOf({ text: t })).toBeNull();
    expect(dedupeKeyOf({ audioId: "a1" })).toBeNull();
  });
});

describe("backoffMs", () => {
  it("grows from 1 minute to 6 hours and stays there", () => {
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(5)).toBe(6 * 3_600_000);
    expect(backoffMs(9)).toBe(6 * 3_600_000);
  });
});

describe("drainInbound", () => {
  it("answers four quick 'Hi' messages once", async () => {
    const handle = vi.fn<Handler>(async () => {});
    await enqueue([msg("Hi"), msg("hi"), msg("Hello"), msg("hii")]);
    const r = await drainInbound(handle);
    expect(handle).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ done: 1, skipped: 3 });
  });

  it("answers the same START code once, but a different phone separately", async () => {
    const handle = vi.fn<Handler>(async () => {});
    await enqueue([msg("START ABCD2345"), msg("start abcd2345"), msg("START ABCD2345", undefined, "+919800000002")]);
    await drainInbound(handle);
    expect(handle).toHaveBeenCalledTimes(2);
  });

  it("always handles answers, even identical ones", async () => {
    const handle = vi.fn<Handler>(async () => {});
    await enqueue([msg("haan"), msg("haan")]);
    await drainInbound(handle);
    expect(handle).toHaveBeenCalledTimes(2);
  });

  it("answers a greeting again after 10 minutes", async () => {
    const handle = vi.fn<Handler>(async () => {});
    await enqueue([msg("Hi")]);
    let t = Date.now() + 5;
    await drainInbound(handle, { now: () => t });
    vi.useFakeTimers({ now: t + 11 * 60_000 });
    t += 11 * 60_000;
    await enqueue([msg("Hi")]);
    await drainInbound(handle, { now: () => t });
    vi.useRealTimers();
    expect(handle).toHaveBeenCalledTimes(2);
  });

  it("keeps a message when a service is down and answers once it is back", async () => {
    let up = false;
    const handle = vi.fn<Handler>(async () => {
      if (!up) throw new RetryLater("openai");
    });
    await enqueue([msg("bukhar nahi hai")]);
    let t = Date.now() + 5;
    expect(await drainInbound(handle, { now: () => t })).toMatchObject({ retry: 1, done: 0 });
    // Not due yet: nothing happens.
    expect(await drainInbound(handle, { now: () => t })).toMatchObject({ retry: 0, done: 0 });
    up = true;
    t += 61_000;
    expect(await drainInbound(handle, { now: () => t })).toMatchObject({ done: 1 });
    expect(handle).toHaveBeenCalledTimes(2);
  });

  it("tells the handler about the last try, then gives up", async () => {
    const finals: boolean[] = [];
    const handle: Handler = async (_m, _id, ctx) => {
      finals.push(ctx.final);
      throw new RetryLater("sarvam");
    };
    await enqueue([msg(undefined, "audio-1")]);
    let t = Date.now() + 5;
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) {
      await drainInbound(handle, { now: () => t });
      t += 7 * 3_600_000;
    }
    expect(finals).toHaveLength(MAX_ATTEMPTS);
    expect(finals.at(-1)).toBe(true);
    expect(finals.slice(0, -1).every((f) => !f)).toBe(true);
  });

  it("never retries after a reply went out (no double replies)", async () => {
    const handle = vi.fn<Handler>(async (_m, _id, ctx) => {
      ctx.commit();
      throw new Error("send failed");
    });
    await enqueue([msg("haan")]);
    let t = Date.now() + 5;
    expect(await drainInbound(handle, { now: () => t })).toMatchObject({ failed: 1 });
    t += 7 * 3_600_000;
    await drainInbound(handle, { now: () => t });
    expect(handle).toHaveBeenCalledTimes(1);
  });

  it("ignores Meta delivering the same message id twice", async () => {
    const handle = vi.fn<Handler>(async () => {});
    const m = msg("haan");
    await enqueue([m]);
    await enqueue([m]);
    await drainInbound(handle);
    await enqueue([m]);
    await drainInbound(handle);
    expect(handle).toHaveBeenCalledTimes(1);
  });

  it("never skips an emergency, even as a repeated greeting-like message", async () => {
    expect(dedupeKeyOf({ text: "hi bahut khoon aa raha hai" })).toBeNull();
  });
});
