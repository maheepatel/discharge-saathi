import { describe, expect, it } from "vitest";
import { recoveryStage, recoveryWave, trendWord } from "@/lib/text/recovery";

const c = (day: number, level: "green" | "amber" | "red" | null, done = true) => ({ day, level, completedAt: done ? "2026-12-01T00:00:00Z" : null });

describe("recovery wave", () => {
  it("steps up on green, flat on amber, down on red", () => {
    const w = recoveryWave([c(3, "amber"), c(1, "green"), c(7, "red")]);
    expect(w.map((p) => [p.day, p.value])).toEqual([[0, 0], [1, 1], [3, 1], [7, 0]]);
    expect(trendWord(w)).toBe("worse");
  });
  it("skips unanswered check-ins instead of guessing", () => {
    const w = recoveryWave([c(1, "green"), c(3, null, false)]);
    expect(w).toHaveLength(2);
    expect(trendWord([w[0]!])).toBe("no answers yet");
  });
  it("places the patient on the follow-up timeline", () => {
    expect(recoveryStage(1, 14).label).toBe("Just home");
    expect(recoveryStage(5, 14).label).toBe("Settling in");
    expect(recoveryStage(10, 14).label).toBe("Healing");
    expect(recoveryStage(15, 14).label).toBe("Follow-up due");
    expect(recoveryStage(30, 14).label).toBe("Follow-up done");
  });
});
