import { NextResponse } from "next/server";
import { env } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { clientIp } from "@/lib/http/client-ip";
import { rateLimit } from "@/lib/http/rate-limit";
import { log } from "@/lib/log";
import { safeNextPath } from "@/lib/auth/redirect";

// Starts "Sign in with Google" (Supabase OAuth, PKCE). A plain link, not a
// form, so the CSP form-action rule doesn't block the hop to Google.
export async function GET(req: Request) {
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const back = (error: string) => NextResponse.redirect(new URL(`/login?error=${error}`, origin));
  if (env.DEMO_MODE) return back("demo");
  try {
    rateLimit("login", clientIp(req.headers));
  } catch {
    return back("rate");
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return back("not_configured");

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(safeNextPath(new URL(req.url).searchParams.get("next")))}`, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) {
    log.warn("google_start_failed", { code: error?.code ?? "no_url" });
    return back("google");
  }
  return NextResponse.redirect(data.url);
}
