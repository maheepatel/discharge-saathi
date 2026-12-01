import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { env } from "@/lib/config/env";
import { DEMO_COOKIE } from "@/lib/auth/cookies";
import { signDemoSession, verifyDemoSession } from "@/lib/auth/demo-session";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { STAFF_ROLES, type StaffContext } from "@/lib/db/types";
import { DEMO_STAFF } from "@/lib/demo/fixtures";

export { DEMO_COOKIE };
export const DEMO_SESSION_MS = 8 * 60 * 60 * 1000;

// Random per process when DEMO_SESSION_SECRET isn't set. Kept on globalThis so
// dev hot reloads don't sign everyone out.
const g = globalThis as typeof globalThis & { __dsDemoSecret?: string };
function demoSecret(): string {
  if (env.DEMO_SESSION_SECRET) return env.DEMO_SESSION_SECRET;
  g.__dsDemoSecret ??= randomBytes(32).toString("hex");
  return g.__dsDemoSecret;
}

export type DemoRole = "nurse" | "admin";

/** Demo sign-in as the ward nurse (default) or as the doctor with admin rights. */
export function issueDemoSessionToken(now = Date.now(), role: DemoRole = "nurse"): string {
  return signDemoSession(
    {
      sub: role === "admin" ? "00000000-0000-4000-8000-0000000000d1" : DEMO_STAFF.userId,
      hid: DEMO_STAFF.hospitalId,
      role: role === "admin" ? "admin" : DEMO_STAFF.role,
      name: role === "admin" ? "Dr Demo (admin)" : DEMO_STAFF.displayName,
      exp: now + DEMO_SESSION_MS,
    },
    demoSecret(),
  );
}

export const demoCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DEMO_SESSION_MS / 1000,
};

const StaffRowSchema = z.object({
  hospital_id: z.uuid(),
  role: z.enum(STAFF_ROLES),
  display_name: z.string().min(1),
});

// Who is signed in, or null. Demo sessions count only in DEMO_MODE, and
// Supabase sessions only outside it, so the two can never mix.
export async function readStaffSession(): Promise<StaffContext | null> {
  if (env.DEMO_MODE) {
    const token = (await cookies()).get(DEMO_COOKIE)?.value;
    if (!token) return null;
    const p = verifyDemoSession(token, demoSecret());
    if (!p) return null;
    return { mode: "demo", userId: p.sub, hospitalId: p.hid, role: p.role, displayName: p.name };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  // getUser() checks the token with Supabase Auth; never trust the cookie alone.
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;

  const { data: row, error: rowError } = await supabase
    .from("staff")
    .select("hospital_id, role, display_name")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (rowError || !row) return null; // signed in, but not staff: deny
  const staff = StaffRowSchema.safeParse(row);
  if (!staff.success) return null;
  return {
    mode: "supabase",
    userId: data.user.id,
    hospitalId: staff.data.hospital_id,
    role: staff.data.role,
    displayName: staff.data.display_name,
  };
}
