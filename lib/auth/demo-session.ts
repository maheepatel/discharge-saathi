import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

// Signed session token for DEMO_MODE only: `base64url(payload).base64url(hmac)`.
// Demo sessions can read only the in-memory demo store, never Supabase.

export const DemoSessionSchema = z
  .object({
    sub: z.uuid(),
    hid: z.uuid(),
    role: z.enum(["doctor", "nurse", "admin"]),
    name: z.string().min(1).max(80),
    exp: z.number().int().positive(),
  })
  .strict();
export type DemoSessionPayload = z.infer<typeof DemoSessionSchema>;

const MIN_SECRET_LENGTH = 32;

function mac(data: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(data).digest();
}

export function signDemoSession(payload: DemoSessionPayload, secret: string): string {
  if (secret.length < MIN_SECRET_LENGTH) throw new Error("Demo session secret is too short");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body, secret).toString("base64url")}`;
}

export function verifyDemoSession(token: string, secret: string, now = Date.now()): DemoSessionPayload | null {
  if (secret.length < MIN_SECRET_LENGTH) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts as [string, string];
  if (!body || !sig) return null;

  const expected = mac(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = DemoSessionSchema.safeParse(json);
  if (!parsed.success || parsed.data.exp <= now) return null;
  return parsed.data;
}
