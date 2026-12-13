"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Card, Spinner } from "@/app/components/ui";

// Close follow-up: "Recovered, fit" (or another outcome). Stops all WhatsApp
// messages for this patient. Can be reopened.

type Option = { id: string; label: string };
export function OutcomeCard({ patientId, closed, outcome, options }: { patientId: string; closed: boolean; outcome: { label: string; note: string | null; closedAt: string } | null; options: readonly Option[] }) {
  const router = useRouter();
  const [choice, setChoice] = useState("recovered");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(body: object) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/patients/${patientId}/outcome`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "Could not save. Try again.");
    router.refresh();
  }

  if (closed) {
    return (
      <Card className="border-green-flag/30 bg-green-50 p-5">
        <p className="flex items-center gap-2 font-bold text-green-flag"><Icon.CheckCircle size={18} /> Follow-up closed{outcome ? `: ${outcome.label}` : ""}</p>
        {outcome?.closedAt ? <p className="mt-1 text-sm text-muted">On {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(outcome.closedAt))}{outcome.note ? ` · ${outcome.note}` : ""}</p> : null}
        <p className="mt-1 text-sm text-muted">No more WhatsApp messages go to this family.</p>
        <Button kind="secondary" className="mt-3" disabled={busy} onClick={() => void send({ action: "reopen" })}>{busy ? <Spinner /> : null} Reopen follow-up</Button>
        {error ? <div className="mt-2"><Banner tone="red" title={error} /></div> : null}
      </Card>
    );
  }
  return (
    <Card className="p-5">
      <p className="font-bold">Close follow-up</p>
      <p className="mt-1 text-sm text-muted">When the patient is fully recovered (fit and fine) or care ends another way. Stops reminders and check-ins.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-sm font-medium">
          Outcome
          <select className="mt-1 block rounded-lg border border-line bg-white px-3 py-2 text-sm" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <label className="min-w-48 flex-1 text-sm font-medium">
          Note (optional)
          <input className="mt-1 block w-full rounded-lg border border-line bg-white px-3 py-2 text-sm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Wound healed, stitches removed at OPD" />
        </label>
        <Button disabled={busy} onClick={() => { if (window.confirm("Close follow-up for this patient? Messages to the family will stop.")) void send({ action: "close", outcome: choice, note }); }}>
          {busy ? <Spinner /> : <Icon.Check size={18} />} Close follow-up
        </Button>
      </div>
      {error ? <div className="mt-2"><Banner tone="red" title={error} /></div> : null}
    </Card>
  );
}
