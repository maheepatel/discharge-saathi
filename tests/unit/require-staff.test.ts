import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
    getAll: () => [...cookieJar].map(([name, value]) => ({ name, value })),
    set: () => {},
  }),
}));

const envState = { DEMO_MODE: true, NODE_ENV: "test", DEMO_SESSION_SECRET: "s".repeat(32) };
vi.mock("@/lib/config/env", () => ({ env: envState }));

const { requireStaff, getStaff } = await import("@/lib/http/require-staff");
const { DEMO_COOKIE, issueDemoSessionToken } = await import("@/lib/auth/session");
const { HttpError } = await import("@/lib/http/errors");

describe("requireStaff (deny by default)", () => {
  beforeEach(() => {
    cookieJar.clear();
    envState.DEMO_MODE = true;
  });

  it("throws 401 when there is no session", async () => {
    await expect(requireStaff()).rejects.toMatchObject({ status: 401 });
    expect(await getStaff()).toBeNull();
  });

  it("throws 401 for a forged cookie", async () => {
    cookieJar.set(DEMO_COOKIE, "eyJzdWIiOiJ4In0.bad");
    await expect(requireStaff()).rejects.toBeInstanceOf(HttpError);
  });

  it("returns the demo staff member for a valid demo session", async () => {
    cookieJar.set(DEMO_COOKIE, issueDemoSessionToken());
    const staff = await requireStaff();
    expect(staff.mode).toBe("demo");
    expect(staff.role).toBe("nurse");
  });

  it("ignores demo sessions once DEMO_MODE is off", async () => {
    cookieJar.set(DEMO_COOKIE, issueDemoSessionToken());
    envState.DEMO_MODE = false;
    await expect(requireStaff()).rejects.toMatchObject({ status: 401 });
  });

  it("enforces an allowed-roles list with 403", async () => {
    cookieJar.set(DEMO_COOKIE, issueDemoSessionToken());
    await expect(requireStaff({ roles: ["doctor"] })).rejects.toMatchObject({ status: 403 });
  });
});
