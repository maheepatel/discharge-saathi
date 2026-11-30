import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/app/components/site-footer";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12">
        <Link href="/" className="text-sm font-semibold text-brand">
          ← Discharge-Saathi
        </Link>
        <h1 className="mt-6 text-3xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted">Last updated {updated}. Draft for the hackathon demo; not legal advice.</p>
        <div className="mt-8 space-y-6 leading-relaxed [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
