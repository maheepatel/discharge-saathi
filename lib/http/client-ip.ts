// The caller's IP for rate limiting. On Vercel, x-forwarded-for is set by the
// platform; its first entry is the client.
export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (fwd) return fwd;
  return headers.get("x-real-ip")?.trim() || "unknown";
}
