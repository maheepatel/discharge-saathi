"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Spinner } from "@/app/components/ui";

type Form = { name: string; city: string; address: string; wardPhoneE164: string; whatsappE164: string };
type Opd = { days: number[]; sessions: { from: number; to: number }[]; slotMinutes: number };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const input = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm transition focus:border-brand disabled:bg-paper";

const FIELDS: { key: keyof Form; label: string; hint?: string }[] = [
  { key: "name", label: "Hospital or clinic name" },
  { key: "city", label: "City" },
  { key: "address", label: "Address" },
  { key: "wardPhoneE164", label: "Ward phone (gets red alerts by SMS and a phone call)", hint: "+91 and 10 digits, no spaces" },
  { key: "whatsappE164", label: "WhatsApp number on QR cards", hint: "The number families message. +91 and 10 digits" },
];

export function HospitalForm({ initial, canEdit, opd: opd0 }: { initial: Form; canEdit: boolean; opd: Opd }) {
  const [opd, setOpd] = useState<Opd>(opd0);
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/hospital", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, opd: { ...opd, sessions: opd.sessions.filter((x) => x.to > x.from) } }) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: data?.error ?? "Could not save. Try again." });
    setMsg({ ok: true, text: "Saved. New reports and messages use these details." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {FIELDS.map((x) => (
        <label key={x.key} className="block text-sm font-semibold">
          {x.label}
          <input className={input} value={f[x.key]} disabled={!canEdit || busy} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} placeholder={x.hint} required={x.key === "name"} />
        </label>
      ))}
      <fieldset className="rounded-xl border border-line p-4" disabled={!canEdit || busy}>
        <legend className="px-1 text-sm font-semibold">OPD hours (families book these times on WhatsApp)</legend>
        <div className="flex flex-wrap gap-2">
          {DAYS.map((d, i) => (
            <label key={d} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={opd.days.includes(i)} onChange={(e) => setOpd({ ...opd, days: e.target.checked ? [...opd.days, i].sort() : opd.days.filter((x) => x !== i) })} /> {d}
            </label>
          ))}
        </div>
        {[0, 1].map((k) => (
          <div key={k} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="w-24 font-medium">{k === 0 ? "Session 1" : "Session 2"}</span>
            <input type="time" className="rounded-lg border border-line px-2 py-1" value={opd.sessions[k] ? hhmm(opd.sessions[k]!.from) : ""} onChange={(e) => { const s = [...opd.sessions]; s[k] = { from: mins(e.target.value), to: s[k]?.to ?? mins(e.target.value) + 120 }; setOpd({ ...opd, sessions: s }); }} />
            <span>to</span>
            <input type="time" className="rounded-lg border border-line px-2 py-1" value={opd.sessions[k] ? hhmm(opd.sessions[k]!.to) : ""} onChange={(e) => { const s = [...opd.sessions]; s[k] = { from: s[k]?.from ?? 600, to: mins(e.target.value) }; setOpd({ ...opd, sessions: s }); }} />
            {k === 1 && opd.sessions[1] ? <button type="button" className="text-xs text-brand hover:underline" onClick={() => setOpd({ ...opd, sessions: opd.sessions.slice(0, 1) })}>Remove</button> : null}
          </div>
        ))}
        <label className="mt-3 flex items-center gap-2 text-sm">
          <span className="w-24 font-medium">Slot length</span>
          <select className="rounded-lg border border-line px-2 py-1" value={opd.slotMinutes} onChange={(e) => setOpd({ ...opd, slotMinutes: Number(e.target.value) })}>
            {[5, 10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
        </label>
      </fieldset>
      {msg ? <Banner tone={msg.ok ? "brand" : "red"} title={msg.text} /> : null}
      {canEdit ? (
        <Button type="submit" disabled={busy}>
          {busy ? <Spinner /> : null} Save settings
        </Button>
      ) : null}
    </form>
  );
}
