import { createHash, randomInt } from "node:crypto";

// TEMPORARY: the join-code rules from PRD §8.5, until Part B's
// lib/identity/join-code.ts lands. Part B keeps these rules.

/** No 0/O/1/I/L, so a code read aloud or off paper is never misread. */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** Only this hash is stored; the code itself exists only on the printed card. */
export function hashJoinCode(code: string, pepper: string): string {
  return createHash("sha256").update(`${pepper}:${code}`).digest("hex");
}
