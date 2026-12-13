"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Button, Card, Spinner, cx } from "@/app/components/ui";
import type { PlanFields } from "@/lib/ai/schemas";

// Edit the draft before approving: medicines, follow-up, care lists, notes.
// Shown to signed-in clinical staff only, and only while the plan is a draft.

type Med = PlanFields["medicines"][number];
type ListKey = "woundCare" | "warningSigns" | "activity" | "conditions" | "allergies" | "diet";

const field = "mt-1 h-10 w-full rounded-lg border border-line bg-white px-3 text-sm transition focus:border-brand";
const area = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm leading-relaxed transition focus:border-brand";
const LISTS: Array<{ key: ListKey; label: string }> = [
  { key: "woundCare", label: "Wound care" },
  { key: "warningSigns", label: "Return to hospital if" },
  { key: "activity", label: "Activity and rest" },
  { key: "conditions", label: "Long-term conditions (one per line)" },
  { key: "allergies", label: "Allergies and drug reactions" },
  { key: "diet", label: "Food preference and diet (one per line)" },
];
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

export function PlanEditor({ patientId, fields }: { patientId: string; fields: PlanFields }) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [meds, setMeds] = useState<Med[]>(fields.medicines);
  const [followUpDate, setFollowUpDate] = useState(fields.followUpDate ?? "");
  const [followUpWith, setFollowUpWith] = useState(fields.followUpWith ?? "");
  const [procedure, setProcedure] = useState(fields.procedure);
  const [lists, setLists] = useState<Record<ListKey, string>>({
    woundCare: fields.woundCare.join("\n"),
    warningSigns: fields.warningSigns.join("\n"),
    activity: fields.activity.join("\n"),
    conditions: (fields.conditions ?? []).join("\n"),
    allergies: (fields.allergies ?? []).join("\n"),
    diet: (fields.diet ?? []).join("\n"),
  });
  const [notes, setNotes] = useState(fields.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = saving || refreshing;

  const setMed = (i: number, patch: Partial<Med>) => setMeds((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));

  if (!open) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4 print:hidden">
        <p className="text-sm">
          <span className="font-semibold">Something wrong?</span> <span className="text-muted">Fix medicines, dates or care notes before approving.</span>
        </p>
        <Button kind="secondary" onClick={() => setOpen(true)}>
          <Icon.Note size={18} /> Edit plan
        </Button>
      </Card>
    );
  }

  async function save() {
    setSaving(true);
    setError(null);
    const body: PlanFields = {
      ...fields,
      procedure,
      medicines: meds,
      followUpDate: followUpDate || null,
      followUpWith: followUpWith || null,
      woundCare: lines(lists.woundCare),
      warningSigns: lines(lists.warningSigns),
      activity: lines(lists.activity),
      conditions: lines(lists.conditions),
      allergies: lines(lists.allergies),
      diet: lines(lists.diet),
      notes: notes || null,
    };
    const res = await fetch(`/api/plans/${patientId}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    if (!res?.ok) {
      setSaving(false);
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      return setError(d?.error ?? "Could not save. Check the fields and try again.");
    }
    startRefresh(() => {
      setSaving(false);
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Card className="space-y-5 p-5 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon.Note size={20} /> Edit plan
        </h2>
        <p className="text-xs text-muted">Saving marks every field as checked by you.</p>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">
          <span className="font-serif text-brand">℞</span> Medicines
        </legend>
        {meds.map((m, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-line p-3 sm:grid-cols-[2fr_1fr_1.4fr_0.8fr_auto] sm:items-end sm:border-0 sm:p-0">
            <label className="col-span-2 text-xs font-medium text-muted sm:col-span-1">
              Medicine {i + 1}
              <input aria-label={`Medicine ${i + 1} name`} value={m.name} maxLength={80} onChange={(e) => setMed(i, { name: e.target.value })} className={cx(field, "text-ink")} placeholder="Paracetamol" />
            </label>
            <label className="text-xs font-medium text-muted">
              Dose
              <input value={m.dose ?? ""} maxLength={80} onChange={(e) => setMed(i, { dose: e.target.value })} className={field} placeholder="500 mg" />
            </label>
            <label className="text-xs font-medium text-muted">
              How often
              <input value={m.frequency ?? ""} maxLength={80} onChange={(e) => setMed(i, { frequency: e.target.value })} className={field} placeholder="1-0-1 after food" />
            </label>
            <label className="text-xs font-medium text-muted">
              Days
              <input
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                value={m.days ?? ""}
                onChange={(e) => setMed(i, { days: e.target.value ? Math.trunc(Number(e.target.value)) : null })}
                className={field}
              />
            </label>
            <button
              type="button"
              onClick={() => setMeds((ms) => ms.filter((_, j) => j !== i))}
              className="h-10 rounded-lg px-3 text-sm font-semibold text-red-flag hover:bg-red-50"
              aria-label={`Remove medicine ${i + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        {meds.length < 20 ? (
          <Button kind="secondary" type="button" onClick={() => setMeds((ms) => [...ms, { name: "", dose: null, frequency: null, days: null }])}>
            <Icon.Plus size={16} /> Add medicine
          </Button>
        ) : null}
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-medium" htmlFor={`${id}-proc`}>
          Procedure
          <select id={`${id}-proc`} value={procedure} onChange={(e) => setProcedure(e.target.value as PlanFields["procedure"])} className={field}>
            <option value="other">Other</option>
            <option value="c-section">LSCS (C-section)</option>
          </select>
        </label>
        <label className="text-sm font-medium">
          Follow-up date
          <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className={field} />
        </label>
        <label className="text-sm font-medium">
          Review at
          <input value={followUpWith} maxLength={300} onChange={(e) => setFollowUpWith(e.target.value)} className={field} placeholder="Dr. Rao, OPD 3" />
        </label>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {LISTS.map(({ key, label }) => (
          <label key={key} className="text-sm font-medium">
            {label} <span className="font-normal text-muted">(one per line)</span>
            <textarea rows={5} value={lists[key]} onChange={(e) => setLists((l) => ({ ...l, [key]: e.target.value }))} className={area} />
          </label>
        ))}
      </div>

      <label className="block text-sm font-medium">
        Notes <span className="font-normal text-muted">(diagnosis first)</span>
        <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} className={area} />
      </label>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {error ? <span className="mr-auto text-sm text-red-flag">{error}</span> : null}
        <Button kind="secondary" type="button" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={busy} aria-busy={busy} onClick={save}>
          {busy ? <Spinner /> : <Icon.Check size={18} />} {busy ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </Card>
  );
}
