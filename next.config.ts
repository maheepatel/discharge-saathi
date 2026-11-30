import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Strict CSP for staff screens and the family web chat.
// 'unsafe-eval' only in dev (React refresh). Media and images may be blobs (recorded voice, photo preview).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  `connect-src 'self' ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}`.trim(),
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Microphone only on our own origin (voice replies); nothing else.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Claude's preview server builds into its own folder so it can run beside
  // your own `pnpm dev` (Next allows one dev server per build folder).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Slim self-contained server for the Docker image.
  output: "standalone",
  poweredByHeader: false,
  // Hide the dev-only Next.js badge in the corner (it never ships to production).
  devIndicators: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
