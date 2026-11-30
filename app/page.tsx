import Link from "next/link";
import { SiteFooter } from "@/app/components/site-footer";

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 py-16">
        <p className="text-sm font-semibold tracking-wide text-brand uppercase">Discharge-Saathi</p>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-balance sm:text-5xl">
          Care that follows the patient home.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted text-pretty">
          A nurse approves the discharge plan. The family hears it as a voice note in Hindi or Tamil, answers check-ins
          on days 1, 3, 7 and 14, and the ward sees red cases first.
        </p>
        <div className="mt-8">
          <Link
            href="/login"
            className="inline-flex h-12 items-center rounded-lg bg-brand px-6 font-semibold text-white hover:bg-brand-dark"
          >
            Staff sign in
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
