// Where to send someone after sign-in. Only our own paths: never "//evil.com",
// "https://…" or "/\evil.com" (open-redirect protection).
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\r\n\t]/.test(next) || next.includes("://")) return fallback;
  return next;
}

export const LOGIN_ERRORS = {
  google: "Google sign-in didn't finish. Please try again.",
  not_staff: "This Google account isn't registered as hospital staff. Ask your ward admin to add your email.",
  demo: "Google sign-in is off in demo mode.",
  not_configured: "Sign-in isn't set up yet.",
  rate: "Too many attempts. Wait a minute and try again.",
} as const;
export type LoginError = keyof typeof LOGIN_ERRORS;
