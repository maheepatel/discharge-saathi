import { NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { safeNextPath } from "@/lib/auth/redirect";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { log } from "@/lib/log";

// Google sends the user back here. Exchange the code for a session, then let
// in only people who have a staff row (deny by default): a Google account on
// its own grants nothing.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? url.origin;
  const back = (error: string) => NextResponse.redirect(new URL(`/login?error=${error}`, origin));
  if (env.DEMO_MODE) return back("demo");

  const code = url.searchParams.get("code");
  if (!code) return back("google");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return back("not_configured");

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    log.warn("google_callback_failed", { code: error?.code ?? "no_user" });
    return back("google");
  }

  const { data: staff } = await supabase.from("staff").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!staff) {
    await supabase.auth.signOut();
    log.warn("google_not_staff", { userId: data.user.id });
    return back("not_staff");
  }
  log.info("google_login", { userId: data.user.id });
  return NextResponse.redirect(new URL(safeNextPath(url.searchParams.get("next")), origin));
}
