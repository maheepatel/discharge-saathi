import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, generateJoinCode, hashJoinCode } from "@/lib/stubs/join-code";

describe("join codes (stub, same rules as PRD §8.5)", () => {
  it("are 8 characters from the no-look-alike alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateJoinCode();
      expect(c).toMatch(new RegExp(`^[${CODE_ALPHABET}]{8}$`));
      expect(c).not.toMatch(/[01OIL]/);
    }
  });
  it("don't repeat across 1000 draws", () => {
    expect(new Set(Array.from({ length: 1000 }, generateJoinCode)).size).toBe(1000);
  });
  it("are stored only as a peppered hash", () => {
    const h = hashJoinCode("K7P2QXAB", "pepper-123");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("K7P2QXAB");
    expect(hashJoinCode("K7P2QXAB", "other")).not.toBe(h);
  });
});
