// Public demo logins for judges. Made-up accounts, listed in the README on
// purpose, and accepted ONLY in demo mode (DEMO_MODE=true: in-memory store,
// made-up patients). The login page shows and prefills them only there.
// A real Supabase staff account must never use these passwords: anyone can
// read them here.

export const DEMO_LOGINS = [
  { role: "admin", label: "Doctor + admin", email: "demo.doctor@example.com", password: "Saathi-Doctor-HKJvdS" },
  { role: "nurse", label: "Nurse", email: "demo.nurse@example.com", password: "Saathi-Nurse-p9Cieu" },
] as const;

export type DemoLogin = (typeof DEMO_LOGINS)[number];

/** The demo login matching this email and password, if any. */
export function matchDemoLogin(email: string, password: string): DemoLogin | undefined {
  const e = email.trim().toLowerCase();
  return DEMO_LOGINS.find((d) => d.email === e && d.password === password);
}
