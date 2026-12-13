import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { silentDay } from "@/lib/checkins/silent";
import { callStageDue } from "@/lib/flags/core";

const H = 3600_000;
const now = Date.parse("2026-12-13T10:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();

describe("silent high-risk patient", () => {
  it("dengue day-1 check-in unanswered for 24 h is silent", () => {
    expect(silentDay("dengue", 2, [{ day: 1, sentAt: ago(25 * H), completedAt: null }], now)).toBe(1);
  });
  it("not silent if answered, too early, low-risk, or past day 4", () => {
    expect(silentDay("dengue", 2, [{ day: 1, sentAt: ago(25 * H), completedAt: ago(20 * H) }], now)).toBeNull();
    expect(silentDay("dengue", 1, [{ day: 1, sentAt: ago(5 * H), completedAt: null }], now)).toBeNull();
    expect(silentDay("fever", 2, [{ day: 1, sentAt: ago(25 * H), completedAt: null }], now)).toBeNull();
    expect(silentDay("surgery", 6, [{ day: 3, sentAt: ago(70 * H), completedAt: null }], now)).toBeNull();
  });
});

describe("emergency call ladder", () => {
  const red = { level: "red" as const, created_at: ago(11 * 60_000), called_at: null, escalated_at: null, call_stage: 0, acknowledged_at: null };
  const nurse = 10 * 60_000;
  const doctor = 20 * 60_000;
  it("rings the nurse after 10 min, then the doctor after 20", () => {
    expect(callStageDue(red, now, nurse, doctor)).toBe(1);
    expect(callStageDue({ ...red, call_stage: 1 }, now, nurse, doctor)).toBeNull();
    expect(callStageDue({ ...red, call_stage: 1, created_at: ago(21 * 60_000) }, now, nurse, doctor)).toBe(2);
    expect(callStageDue({ ...red, call_stage: 2, created_at: ago(60 * 60_000) }, now, nurse, doctor)).toBeNull();
  });
  it("stops when Mark called or someone pressed 1; never for amber", () => {
    expect(callStageDue({ ...red, called_at: ago(1000) }, now, nurse, doctor)).toBeNull();
    expect(callStageDue({ ...red, acknowledged_at: ago(1000) }, now, nurse, doctor)).toBeNull();
    expect(callStageDue({ ...red, level: "amber" }, now, nurse, doctor)).toBeNull();
  });
  it("waits before the first call", () => {
    expect(callStageDue({ ...red, created_at: ago(5 * 60_000) }, now, nurse, doctor)).toBeNull();
  });
});
