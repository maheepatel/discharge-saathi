import { describe, expect, it } from "vitest";
import rulebookJson from "@/content/rules/c-section.json";
import { DEMO_SCENARIOS } from "@/lib/demo/canned";
import { overdueForEscalation, sortFlags } from "@/lib/flags/core";
import { parseRulebook, triage } from "@/lib/triage/rules-engine";
import { detectEmergency } from "@/lib/triage/emergency";

const f = (id: string, level: "red" | "amber", created: string, extra: Partial<{ called_at: string | null; escalated_at: string | null }> = {}) => ({
  id,
  level,
  created_at: created,
  called_at: null,
  escalated_at: null,
  ...extra,
});

describe("sortFlags", () => {
  it("puts red before amber, then oldest first", () => {
    const sorted = sortFlags([
      f("a1", "amber", "2026-11-30T08:00:00Z"),
      f("r2", "red", "2026-11-30T09:00:00Z"),
      f("r1", "red", "2026-11-30T07:00:00Z"),
      f("a0", "amber", "2026-11-30T06:00:00Z"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["r1", "r2", "a0", "a1"]);
  });
});

describe("overdueForEscalation", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const twoHours = 2 * 60 * 60 * 1000;
  it("escalates red flags not called within the window, exactly at the boundary", () => {
    const flags = [
      f("late", "red", "2026-11-30T10:00:00Z"), // exactly 2 h
      f("fresh", "red", "2026-11-30T10:01:00Z"), // 1 h 59 m
      f("amber", "amber", "2026-11-30T06:00:00Z"),
      f("called", "red", "2026-11-30T06:00:00Z", { called_at: "2026-11-30T06:30:00Z" }),
      f("done", "red", "2026-11-30T06:00:00Z", { escalated_at: "2026-11-30T08:00:00Z" }),
    ];
    expect(overdueForEscalation(flags, now, twoHours).map((x) => x.id)).toEqual(["late"]);
  });
});

describe("demo scenarios run through the real rules", () => {
  const book = parseRulebook(rulebookJson);
  it.each(DEMO_SCENARIOS.map((s) => [s.id, s] as const))("%s gives its expected level", (_id, s) => {
    const emergency = detectEmergency(s.transcript).emergency;
    const r = triage(book, s.answers, { emergency, finalAttempt: true });
    expect(r.status).toBe("complete");
    if (r.status === "complete") expect(r.level).toBe(s.expected);
  });
});
