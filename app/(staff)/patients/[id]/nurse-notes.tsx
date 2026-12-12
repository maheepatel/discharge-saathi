"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Card, Chip, SectionTitle, Spinner } from "@/app/components/ui";
import { REPORT_SECTIONS, type NurseReport } from "@/lib/notes/report";
import { WisprMic } from "../../intake/wispr-mic";

// Nurse speaks the shift note (Wispr), the server sorts it into a nursing
// report, the nurse checks and edits it, then signs and saves. The raw words
// stay beside the report, and saved notes print as a one-page sheet.

type Note = { id: string; author: string | null; rawText: string; report: NurseReport; createdAt: string };
type ListKey = (typeof REPORT_SECTIONS)[number]["key"];

const area = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm leading-relaxed transition focus:border-brand";
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));

function toText(r: NurseReport) {
  return {
    situation: r.situation ?? "",
    vitals: r.vitals.map((v) => `${v.name}: ${v.value}`).join("\n"),
    ...(Object.fromEntries(REPORT_SECTIONS.map((s) => [s.key, r[s.key].join("\n")])) as Record<ListKey, string>),
  };
}

function fromText(t: ReturnType<typeof toText>): NurseReport {
  return {
    situation: t.situation.trim() || null,
    vitals: lines(t.vitals).map((l) => {
      const [name, ...rest] = l.split(":");
      return { name: name!.trim(), value: rest.join(":").trim() || "-" };
    }),
    ...(Object.fromEntries(REPORT_SECTIONS.map((s) => [s.key, lines(t[s.key])])) as Record<ListKey, string[]>),
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function printNote(n: Note, patientName: string) {
  const r = n.report;
  const sec = (label: string, items: string[]) => `<h3>${esc(label)}</h3>${items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "<p class=m>Not stated</p>"}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Nursing note</title><style>
body{font:14px/1.5 system-ui,sans-serif;margin:32px;color:#111}h1{font-size:20px;margin:0}h3{font-size:13px;text-transform:uppercase;letter-spacing:.04em;margin:18px 0 4px;color:#333}
.m{color:#777;margin:0}ul{margin:0;padding-left:18px}table{border-collapse:collapse}td{border:1px solid #ccc;padding:3px 10px}.raw{margin-top:24px;padding:10px;border:1px dashed #aaa;font-size:12px;color:#444}.sig{margin-top:40px;display:flex;justify-content:space-between}
</style></head><body><h1>Nursing note: ${esc(patientName)}</h1><p class=m>${esc(when(n.createdAt))} · by ${esc(n.author ?? "staff")}</p>
<h3>Situation</h3><p>${r.situation ? esc(r.situation) : '<span class=m>Not stated</span>'}</p>
<h3>Vitals</h3>${r.vitals.length ? `<table>${r.vitals.map((v) => `<tr><td>${esc(v.name)}</td><td>${esc(v.value)}</td></tr>`).join("")}</table>` : "<p class=m>Not stated</p>"}
${REPORT_SECTIONS.map((s) => sec(s.label, r[s.key])).join("")}
<div class=raw><b>Dictated words (as spoken):</b><br>${esc(n.rawText)}</div>
<div class=sig><span>Nurse signature: ____________________</span><span>Checked by: ____________________</span></div>
<script>window.onload=()=>{window.print()}</script></body></html>`;
  const w = window.open("", "_blank", "width=800,height=900");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export function NurseNotes({ patientId, patientName, notes, wispr }: { patientId: string; patientName: string; notes: Note[]; wispr: boolean }) {
  const router = useRouter();
  const [raw, setRaw] = useState("");
  const [draft, setDraft] = useState<ReturnType<typeof toText> | null>(null);
  const [engine, setEngine] = useState<string | null>(null);
  const [busy, setBusy] = useState<"format" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startRefresh] = useTransition();

  async function format() {
    setBusy("format");
    setError(null);
    const res = await fetch(`/api/patients/${patientId}/notes/draft`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: raw }) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = res?.ok ? ((await res.json()) as { report: NurseReport; engine: string }) : null;
    setBusy(null);
    if (!data) return setError("Could not make the report. Check the words and try again.");
    setDraft(toText(data.report));
    setEngine(data.engine);
  }

  async function save() {
    if (!draft) return;
    setBusy("save");
    setError(null);
    const res = await fetch(`/api/patients/${patientId}/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: raw, report: fromText(draft) }) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    if (!res?.ok) {
      setBusy(null);
      const msg = (await res?.json().catch(() => null)) as { error?: string } | null;
      return setError(msg?.error ?? "Could not save. Try again.");
    }
    startRefresh(() => {
      setBusy(null);
      setRaw("");
      setDraft(null);
      router.refresh();
    });
  }

  return (
    <section aria-labelledby="notes" className="space-y-3">
      <div id="notes">
        <SectionTitle icon={<Icon.Mic size={18} />} count={notes.length}>
          Nurse notes
        </SectionTitle>
      </div>
      <Card className="space-y-4 p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="note-raw" className="text-sm font-semibold">
              Speak or type the shift note
            </label>
            {wispr ? <WisprMic disabled={busy !== null} onText={(t) => setRaw((r) => (r ? `${r.trimEnd()} ${t}` : t))} /> : null}
          </div>
          <textarea
            id="note-raw"
            rows={4}
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="e.g. BP 130 by 80, pulse 88, no fever. Dressing changed, wound clean. Gave paracetamol 650 at 2 pm. Watch urine output tonight."
            className={area}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button kind="secondary" disabled={raw.trim().length < 5 || busy !== null} onClick={format}>
              {busy === "format" ? <Spinner /> : <Icon.Sparkle size={16} />} Make report
            </Button>
            <span className="text-xs text-muted">The report only sorts what you said. Empty parts print as &quot;Not stated&quot;.</span>
          </div>
        </div>

        {draft ? (
          <div className="space-y-3 rounded-xl border border-line bg-paper/60 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold">Check the report, then sign</h3>
              <Chip tone={engine === "rules" ? "neutral" : "brand"}>{engine === "rules" ? "Sorted by rules (no AI)" : "Sorted by AI: check every line"}</Chip>
            </div>
            <label className="block text-xs font-semibold">
              Situation
              <input value={draft.situation} onChange={(e) => setDraft({ ...draft, situation: e.target.value })} className={`${area} h-10 py-0`} />
            </label>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block text-xs font-semibold">
                Vitals (one per line, name: value)
                <textarea rows={3} value={draft.vitals} onChange={(e) => setDraft({ ...draft, vitals: e.target.value })} className={area} />
              </label>
              {REPORT_SECTIONS.map((s) => (
                <label key={s.key} className="block text-xs font-semibold">
                  {s.label}
                  <textarea rows={3} value={draft[s.key]} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} className={area} />
                </label>
              ))}
            </div>
            <p className="rounded-lg bg-white px-3 py-2 text-xs text-muted">
              <b>Your words:</b> {raw}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy !== null} onClick={save}>
                {busy === "save" ? <Spinner /> : <Icon.Check size={16} />} Sign and save
              </Button>
              <Button kind="secondary" disabled={busy !== null} onClick={() => setDraft(null)}>
                Discard
              </Button>
            </div>
          </div>
        ) : null}
        {error ? <Banner tone="red" title={error} /> : null}

        {notes.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {notes.map((n) => (
              <li key={n.id} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{n.report.situation ?? "Nursing note"}</span>
                  <span className="text-xs text-muted">
                    {when(n.createdAt)} · {n.author ?? "staff"}
                  </span>
                  <button type="button" onClick={() => printNote(n, patientName)} className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-xs font-semibold hover:text-brand">
                    <Icon.File size={14} /> Print
                  </button>
                </div>
                {n.report.vitals.length ? <p className="mt-1 text-sm">{n.report.vitals.map((v) => `${v.name} ${v.value}`).join(" · ")}</p> : null}
                {n.report.concerns.length ? <p className="mt-1 text-sm text-amber-flag">Concerns: {n.report.concerns.join("; ")}</p> : null}
                {n.report.handover.length ? <p className="mt-1 text-sm">Handover: {n.report.handover.join("; ")}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No notes yet.</p>
        )}
      </Card>
    </section>
  );
}
