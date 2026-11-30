import { describe, expect, it } from "vitest";
import { routeAccess } from "@/lib/auth/route-access";

describe("routeAccess (login before anything)", () => {
  it.each(["/", "/login", "/privacy", "/terms", "/auth/google", "/auth/callback", "/start/K7P2QXAB", "/icon.svg", "/_next/static/x.js", "/api/health"])(
    "%s is public",
    (p) => expect(routeAccess(p)).toBe("public"),
  );
  it.each(["/dashboard", "/intake", "/confirm/abc", "/card/abc", "/anything-new", "/login-fake", "/startx"])(
    "%s needs a staff login (deny by default)",
    (p) => expect(routeAccess(p)).toBe("staff-page"),
  );
  it.each(["/api/intake/dictation", "/api/flags/x/called", "/api/demo/simulate-reply", "/api/whatsappx"])(
    "%s is a staff-only API",
    (p) => expect(routeAccess(p)).toBe("staff-api"),
  );
  it.each(["/api/whatsapp/webhook", "/api/family/abc/message", "/family/abc"])(
    "%s checks its own signature or token",
    (p) => expect(routeAccess(p)).toBe("self-auth-api"),
  );
  it("ignores a trailing slash", () => {
    expect(routeAccess("/dashboard/")).toBe("staff-page");
    expect(routeAccess("/login/")).toBe("public");
  });
});
