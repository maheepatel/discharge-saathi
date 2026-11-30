import { redirect } from "next/navigation";
import { Icon } from "@/app/components/icons";
import { SiteFooter } from "@/app/components/site-footer";
import { Card } from "@/app/components/ui";
import { env } from "@/lib/config/env";
import { getStaff } from "@/lib/http/require-staff";
import { LoginForm } from "./login-form";

export const metadata = { title: "Staff sign in" };

export default async function LoginPage() {
  if (await getStaff()) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <Card className="p-6 sm:p-8">
          <span className="grid size-11 place-items-center rounded-xl bg-brand text-white">
            <Icon.Plus size={22} strokeWidth={2.5} />
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">Staff sign in</h1>
          <p className="mt-1 mb-6 text-sm text-muted">For ward nurses and doctors. Families don&apos;t need an account.</p>
          <LoginForm demoMode={env.DEMO_MODE} />
        </Card>
        <ul className="mt-6 grid gap-2 text-sm text-muted sm:grid-cols-3">
          <li className="flex items-center gap-2"><Icon.Shield size={16} /> Nurse approves first</li>
          <li className="flex items-center gap-2"><Icon.Globe size={16} /> 4 languages</li>
          <li className="flex items-center gap-2"><Icon.Phone size={16} /> Red cases first</li>
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
