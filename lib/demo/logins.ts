// Public demo logins for judges. These are demo accounts, not real people or
// real emails, and are listed in the README on purpose. The same email and
// password work in demo mode (no keys, Docker) and on the live site, where
// they are real staff accounts in the hospital's database.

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
