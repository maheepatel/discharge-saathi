import Link from "next/link";
import { Icon } from "@/app/components/icons";
import { SiteFooter } from "@/app/components/site-footer";
import { ButtonLink, Chip } from "@/app/components/ui";

const STEPS = [
  { icon: <Icon.Mic />, title: "Doctor dictates once", text: "Wispr Flow, a typed note, a PDF or a photo of the summary." },
  { icon: <Icon.CheckCircle />, title: "Nurse approves", text: "Every medicine and dose checked against the original." },
  { icon: <Icon.Globe />, title: "Family hears it", text: "WhatsApp voice notes in Hindi, Tamil, Kannada or English." },
  { icon: <Icon.Calendar />, title: "Check-ins on days 3, 6, 9, 12, 15", text: "Fever? Stitches? Pain? Answered by voice." },
  { icon: <Icon.Phone />, title: "Red cases first", text: "Signed rules flag who to call. No call in 2 hours escalates." },
];

const SAFETY = [
  ["The AI never decides who is at risk", "Clinician-signed rules in code mark red, amber or green."],
  ["Nothing reaches a family unapproved", "The send path refuses any plan a nurse hasn't approved."],
  ["Data stays minimal", "No Aadhaar numbers, nothing personal in logs, media deleted after 30 days."],
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
        <span className="flex items-center gap-2 font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-brand text-white">
            <Icon.Plus size={18} strokeWidth={2.5} />
          </span>
          Discharge-Saathi
        </span>
        <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-brand hover:bg-teal-50">
          Staff sign in
        </Link>
      </header>

      <main className="flex-1">
        {/* Hero: what it is, for whom, one hard fact, and the real product */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-2 lg:py-20">
          <div>
            <Chip tone="brand">For every patient going home · any diagnosis</Chip>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-balance sm:text-5xl">
              Discharge follow-up that speaks the family&apos;s language
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted text-pretty">
              The nurse approves the plan once. The family gets it as voice notes and answers four short check-ins. The ward
              sees red cases first.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ButtonLink href="/login" className="h-12 px-6">
                Open the ward demo <Icon.ChevronRight size={18} />
              </ButtonLink>
              <span className="text-sm text-muted">No sign-up: made-up patients only</span>
            </div>
          </div>

          {/* A real slice of the dashboard, drawn in HTML */}
          <div className="rounded-3xl bg-paper p-3 ring-1 ring-line sm:p-4" aria-label="Ward dashboard preview">
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-line">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-bold">Ward dashboard</p>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span className="size-2 rounded-full bg-green-flag" /> Live
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["2", "Call now", "text-red-flag"],
                  ["1", "Check soon", "text-amber-flag"],
                  ["14", "At home", "text-ink"],
                ].map(([n, l, c]) => (
                  <div key={l} className="rounded-xl bg-paper p-2">
                    <p className={`text-2xl font-bold tabular-nums ${c}`}>{n}</p>
                    <p className="text-[11px] text-muted">{l}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 rounded-xl border-l-4 border-l-red-flag bg-white p-3 ring-1 ring-line">
                <div className="flex items-center justify-between">
                  <Chip tone="red">Red · call now</Chip>
                  <span className="text-[11px] text-muted">waiting 12 min</span>
                </div>
                <p className="mt-1.5 font-bold">Meena R.</p>
                <p className="text-sm">Fever with fluid from the stitches</p>
                <p className="mt-1.5 rounded-lg bg-paper px-2 py-1 text-xs text-muted italic">“Kal raat se bukhaar hai, tanke se paani…”</p>
              </div>
              <div className="mt-2 flex items-center justify-between rounded-xl bg-paper px-3 py-2 text-sm">
                <span className="font-semibold">Paracetamol 500 mg</span>
                <span className="rounded-md bg-teal-50 px-2 py-0.5 font-mono font-bold text-brand">1-1-1</span>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="border-y border-line bg-white" aria-labelledby="how">
          <div className="mx-auto w-full max-w-6xl px-4 py-14">
            <h2 id="how" className="text-2xl font-bold tracking-tight">How the five steps work</h2>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-2xl bg-paper p-4 transition hover:-translate-y-0.5">
                  <span className="flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-xl bg-brand text-white">{s.icon}</span>
                    <span className="text-sm font-bold text-muted tabular-nums">0{i + 1}</span>
                  </span>
                  <h3 className="mt-3 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Safety */}
        <section className="mx-auto w-full max-w-6xl px-4 py-14" aria-labelledby="safety">
          <h2 id="safety" className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Icon.Shield className="text-brand" /> Safety rules built into the code
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {SAFETY.map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-line bg-white p-5">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Languages:</span>
            {[
              ["हिंदी", "hi"],
              ["தமிழ்", "ta"],
              ["ಕನ್ನಡ", "kn"],
              ["English", "en"],
            ].map(([n, l]) => (
              <span key={l} lang={l} className="rounded-full bg-white px-3 py-1 font-medium ring-1 ring-line">
                {n}
              </span>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
