import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { alertTwiml } from "@/lib/channels/voice-call";
import { callMessage } from "@/lib/flags/call-ladder";

describe("alert call content", () => {
  it("escapes the message and asks for 1 when a callback exists", () => {
    const x = alertTwiml("Asha <day 2> & pain", "https://x.test/api/voice/ack?f=1&t=2");
    expect(x).toContain("Asha &lt;day 2&gt; &amp; pain");
    expect(x).toContain('action="https://x.test/api/voice/ack?f=1&amp;t=2"');
    expect(x).toContain("Press 1");
  });
  it("no callback: still reads the alert, no Gather", () => {
    expect(alertTwiml("Hello", null)).not.toContain("Gather");
  });
  it("says first name, day and minutes only", () => {
    const now = Date.parse("2026-12-13T10:00:00+05:30");
    const m = callMessage("Asha Kumari", "2026-12-11", ["heavy bleeding"], new Date(now - 12 * 60_000).toISOString(), now);
    expect(m).toBe("Red alert from Discharge Saathi. Asha, day 2 after discharge, reported heavy bleeding. Nobody has called the family for 12 minutes.");
  });
});
