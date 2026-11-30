// Liveness check for Docker / uptime monitors. Reveals nothing about config.
export function GET() {
  return Response.json({ ok: true });
}
