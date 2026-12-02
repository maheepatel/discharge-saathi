import { headers } from "next/headers";
import { PageHeader } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { runChecks } from "@/lib/status/checks";

export const metadata = { title: "System status" };
export const dynamic = "force-dynamic";

// One page that answers "is every connected tool working right now?",
// checked live from this server with this server's keys.
export default async function StatusPage() {
  await requireStaffPage();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host") ?? ""}`;
  const checks = await runChecks(origin);

  return (
    <main className="space-y-6">
      <PageHeader eyebrow="System status" title="Connected tools" meta={<span>Checked live just now from this server. Refresh to check again.</span>} />
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-line">
        {checks.map((c) => (
          <div key={c.name} className="flex flex-col gap-1 border-b border-line px-4 py-3 last:border-b-0 sm:flex-row sm:items-start sm:gap-4">
            <span className="w-6 shrink-0 text-lg" aria-label={c.ok === true ? "working" : c.ok === false ? "problem" : "optional"}>
              {c.ok === true ? "✅" : c.ok === false ? "❌" : "➖"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {c.name} <span className="font-normal text-muted">· {c.role}</span>
              </p>
              <p className="text-sm break-words">{c.detail}</p>
              {c.fix ? <p className="mt-0.5 text-sm text-amber-flag">Fix: {c.fix}</p> : null}
            </div>
            {c.ms !== undefined ? <span className="shrink-0 text-xs text-muted tabular-nums">{c.ms} ms</span> : null}
          </div>
        ))}
      </div>
      <div className="rounded-2xl bg-teal-50 p-4 text-sm ring-1 ring-inset ring-brand/20">
        <p className="font-semibold text-brand">How a family message travels</p>
        <p className="mt-1">
          Phone → <b>Meta WhatsApp</b> → <b>this app</b> (/api/whatsapp/webhook) → voice to text (<b>Sarvam</b>) → answers (<b>OpenAI</b>) → rules decide red / amber /
          green → saved in <b>Supabase</b> → reply as voice (<b>Sarvam</b>) + text through <b>Meta</b> → phone. Each step writes a log line in Vercel → Logs
          (wa_reply, wa_checkin_done, tts_skipped, wa_send_failed).
        </p>
      </div>
    </main>
  );
}
