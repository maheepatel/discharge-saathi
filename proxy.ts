import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE } from "@/lib/auth/cookies";
import { routeAccess } from "@/lib/auth/route-access";

// The front door: everyone signs in before anything that isn't public.
//   * Staff pages without a session → /login?next=<where they were going>
//   * Staff APIs without a session  → 401 JSON
//   * Public pages and self-authenticating APIs (webhook signature, family
//     link token) pass through.
// Real mode verifies the Supabase session (getUser) and refreshes its cookie.
// Pages and APIs still re-check with requireStaffPage / requireStaff.
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const access = routeAccess(pathname);
  if (access === "public" || access === "self-auth-api") return NextResponse.next();

  const demo = process.env.DEMO_MODE !== "false";
  let response = NextResponse.next({ request });
  let signedIn = false;

  if (demo) {
    // Presence only here; the HMAC signature is verified by requireStaff*.
    signedIn = request.cookies.has(DEMO_COOKIE);
  } else {
    const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (rawUrl && key && URL.canParse(rawUrl)) {
      const supabase = createServerClient(new URL(rawUrl).origin, key, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (list) => {
            for (const { name, value } of list) request.cookies.set(name, value);
            response = NextResponse.next({ request });
            for (const { name, value, options } of list) response.cookies.set(name, value, options);
          },
        },
      });
      const { data } = await supabase.auth.getUser();
      signedIn = Boolean(data.user);
    }
  }

  if (signedIn) return response;

  if (access === "staff-api") {
    return NextResponse.json({ error: "Sign in required.", requestId: crypto.randomUUID() }, { status: 401 });
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  // Everything except Next's static files; routeAccess decides the rest.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
