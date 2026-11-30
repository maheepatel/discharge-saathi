import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Refreshes the Supabase staff session cookie on each request, as @supabase/ssr
// requires. This is not authorization: pages and routes check with
// requireStaffPage() / requireStaff(). In DEMO_MODE or without Supabase it
// does nothing.
export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (process.env.DEMO_MODE !== "false" || !url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  await supabase.auth.getUser();
  return response;
}

export const config = {
  // Skip static files and the WhatsApp webhook (no staff session there).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|api/whatsapp).*)"],
};
