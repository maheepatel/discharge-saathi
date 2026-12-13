// Who may open which path, decided before any page or API runs (proxy.ts).
// Deny by default: anything not listed public needs a signed-in staff member.
// Pages and APIs still check the session themselves (requireStaffPage /
// requireStaff); this is the front door, not the only lock.

export type Access = "public" | "staff-page" | "staff-api" | "self-auth-api";

const PUBLIC_PAGES = new Set(["/", "/login", "/privacy", "/terms"]);
const PUBLIC_PREFIXES = ["/auth/", "/start/", "/_next/"]; // Google sign-in, family start page (code-checked), assets
// media/: the public demo video for the README (GitHub cannot play large repo videos).
const PUBLIC_FILES = /^\/(icon\.svg|favicon\.ico|robots\.txt|sitemap\.xml|api\/health|media\/[a-z0-9-]+\.(mp4|jpg|png))$/;
// APIs that prove identity themselves: Meta's signature (webhook), family link token, cron secret.
const SELF_AUTH_API = ["/api/whatsapp/", "/api/family/", "/api/cron/", "/api/voice/"]; // cron: CRON_SECRET header; voice: signed flag token

export function routeAccess(pathname: string): Access {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (PUBLIC_PAGES.has(path) || PUBLIC_FILES.test(path)) return "public";
  if (PUBLIC_PREFIXES.some((p) => `${path}/`.startsWith(p))) return "public";
  if (path.startsWith("/api/")) {
    return SELF_AUTH_API.some((p) => `${path}/`.startsWith(p)) ? "self-auth-api" : "staff-api";
  }
  // The family web chat page authenticates by its signed link token (B4).
  if (path.startsWith("/family/")) return "self-auth-api";
  return "staff-page";
}
