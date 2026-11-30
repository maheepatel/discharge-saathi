import { redirect } from "next/navigation";
import { SiteFooter } from "@/app/components/site-footer";
import { env } from "@/lib/config/env";
import { getStaff } from "@/lib/http/require-staff";
import { LoginForm } from "./login-form";

export const metadata = { title: "Staff sign in" };

export default async function LoginPage() {
  if (await getStaff()) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-12">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">Discharge-Saathi</p>
        <h1 className="mt-2 text-2xl font-bold">Staff sign in</h1>
        <p className="mt-1 mb-6 text-sm text-muted">For ward nurses and doctors. Families don&apos;t need an account.</p>
        <LoginForm demoMode={env.DEMO_MODE} />
      </main>
      <SiteFooter />
    </div>
  );
}
