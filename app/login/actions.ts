"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/config/env";
import { DEMO_COOKIE, demoCookieOptions, issueDemoSessionToken } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { clientIp } from "@/lib/http/client-ip";
import { HttpError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { log } from "@/lib/log";
import { safeNextPath } from "@/lib/auth/redirect";

export type LoginState = { error: string | null };

const CredentialsSchema = z
  .object({
    email: z.email().max(254),
    password: z.string().min(8).max(200),
  })
  .strict();

// Same message for every failure, so the form can't be used to find accounts.
const BAD_LOGIN = "Email or password is wrong.";

async function limitByIp(): Promise<string | null> {
  try {
    rateLimit("login", clientIp(await headers()));
    return null;
  } catch (err) {
    if (err instanceof HttpError) return err.publicMessage;
    throw err;
  }
}

export async function signIn(_prev: LoginState, form: FormData): Promise<LoginState> {
  const limited = await limitByIp();
  if (limited) return { error: limited };
  if (env.DEMO_MODE) return { error: "Demo mode is on. Use the demo sign-in button." };

  // Pick fields explicitly: Next adds its own hidden fields to the FormData.
  const parsed = CredentialsSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: BAD_LOGIN };

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: "Sign-in is not set up yet." };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    log.warn("login_failed", { code: error.code ?? "unknown" });
    return { error: BAD_LOGIN };
  }
  redirect(safeNextPath(String(form.get("next") ?? "")));
}

export async function signInDemo(_prev: LoginState, form: FormData): Promise<LoginState> {
  const limited = await limitByIp();
  if (limited) return { error: limited };
  if (!env.DEMO_MODE) return { error: "Demo sign-in is turned off." };
  const role = form.get("role") === "admin" ? "admin" : "nurse";
  (await cookies()).set(DEMO_COOKIE, issueDemoSessionToken(Date.now(), role), demoCookieOptions);
  redirect(safeNextPath(String(form.get("next") ?? "")));
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  jar.delete(DEMO_COOKIE);
  if (!env.DEMO_MODE) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }
  redirect("/login");
}
