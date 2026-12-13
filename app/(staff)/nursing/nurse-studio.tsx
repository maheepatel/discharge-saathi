"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/app/components/icons";
import { goToLoginIfSignedOut } from "@/app/components/session";
import { Banner, Button, Card, Chip, cx, Spinner, Stepper } from "@/app/components/ui";
import { scoresFor, warningsFor } from "@/lib/nursing/scores";
import { PATIENT_TYPES, templateById, templatesFor, type Field, type PatientType } from "@/lib/nursing/templates";
import { WisprMic } from "../intake/wispr-mic";
import { printReport, ReportCard, when, type SavedReport } from "./report-view";
import { SpeechMic } from "./speech-mic";
import { demoNote } from "@/lib/nursing/demo-notes";

// Nurse visit: pick the patient (name or ID), the patient type and the report
// format, dictate, then check the draft form, approve and save (and print).
// The format must be chosen before dictating: the app reminds and blocks.

export type StudioPatient = { id: string; name: string; shortId: string; detail: string; guess: PatientType; allergies: string[]; conditions: string[]; diet: string[] };

// Formats grouped the way a ward uses them, so 31 formats don't read as one wall.
const FORMAT_GROUPS: { id: string; label: string; ids: string[] }[] = [
  { id: "ward", label: "Ward routine", ids: ["vitals", "shift", "sbar", "fdar", "io", "meds", "care_plan", "admission", "discharge_note"] },
  { id: "monitor", label: "Monitoring", ids: ["dengue", "diabetic", "cardiac", "neuro", "risk", "wound", "iv", "transfusion"] },
  { id: "surgery", label: "Surgery", ids: ["preop", "who_ssc", "postop", "procedure", "daycare"] },
  { id: "mch", label: "Mother and child", ids: ["labour", "postnatal", "newborn", "paeds"] },
  { id: "er", label: "OPD and emergency", ids: ["opd_triage", "triage_er"] },
  { id: "special", label: "ICU and special", ids: ["icu_flow", "dialysis", "chemo"] },
];
type Draft = { values: Record<string, string>; unclear: string[]; engine: string };

const input = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm transition focus:border-brand";
const DONE = /\b(done report|report done|end report|finish report|report finished|report complete|done)\s*[.!]?\s*$/i;
const STEPS = ["Patient", "Format", "Dictate", "Check & approve"] as const;

export function NurseStudio({ patients, wispr, hospitalName, preselect, recent }: { patients: StudioPatient[]; wispr: boolean; hospitalName: string; preselect: string | null; recent: (SavedReport & { patientId: string })[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [patientId, setPatientId] = useState<string | null>(preselect && patients.some((p) => p.id === preselect) ? preselect : null);
  const patient = patients.find((p) => p.id === patientId) ?? null;
  const [ptype, setPtype] = useState<PatientType>(patient?.guess ?? "general");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const template = templateId ? templateById(templateId) : null;
  const [raw, setRawState] = useState("");
  const rawRef = useRef("");
  const setRaw = (v: string) => {
    rawRef.current = v;
    setRawState(v);
  };
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<"draft" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState(false);
  const [saved, setSaved] = useState<SavedReport | null>(null);
  const [fq, setFq] = useState("");
  const [group, setGroup] = useState<string>("suggested");
  const formatRef = useRef<HTMLDivElement>(null);

  const step = !patient ? 0 : !template ? 1 : !draft ? 2 : 3;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return patients.slice(0, 8);
    return patients.filter((p) => p.name.toLowerCase().includes(q) || p.shortId.toLowerCase().includes(q) || p.id.toLowerCase().startsWith(q)).slice(0, 8);
  }, [patients, query]);
  const list = templatesFor(ptype);
  const fits = (forTypes: readonly string[] | "all") => forTypes !== "all" && forTypes.includes(ptype);
  // Most specific first: a dengue chart (made for fever only) beats an I/O chart made for many types.
  const fitting = list.filter((t) => fits(t.forTypes)).sort((x, y) => (x.forTypes as readonly string[]).length - (y.forTypes as readonly string[]).length);
  const suggested = fitting.slice(0, 3);
  const shown = (() => {
    const q = fq.trim().toLowerCase();
    if (q) return list.filter((t) => `${t.title} ${t.purpose}`.toLowerCase().includes(q));
    if (group === "suggested") return fitting.slice(3).concat(list.filter((t) => t.forTypes === "all")).slice(0, 9);
    const g = FORMAT_GROUPS.find((x) => x.id === group);
    return g ? g.ids.map((id) => list.find((t) => t.id === id)).filter((t): t is NonNullable<typeof t> => Boolean(t)) : list;
  })();
  const patientRecent = patient ? recent.filter((r) => r.patientId === patient.id) : [];

  // Reminder: a patient is chosen but no format after 15 seconds.
  useEffect(() => {
    if (!patient || template) return;
    const id = setTimeout(() => setNudge(true), 15_000);
    return () => clearTimeout(id);
  }, [patient, template]);

  function pickPatient(p: StudioPatient) {
    setPatientId(p.id);
    setPtype(p.guess);
    setTemplateId(null);
    setDraft(null);
    setSaved(null);
    setRaw("");
  }
  function needFormat(): boolean {
    if (template) return false;
    setNudge(true);
    formatRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    return true;
  }
  function addSpoken(t: string) {
    if (needFormat()) return;
    // rawRef, not raw: several phrases can arrive before React re-renders.
    const prev = rawRef.current;
    const next = prev ? `${prev.trimEnd()} ${t}` : t;
    if (DONE.test(next)) {
      const clean = next.replace(DONE, "").trim();
      rawRef.current = clean;
      setRaw(clean);
      if (clean.length >= 3) void makeDraft(clean);
    } else {
      rawRef.current = next;
      setRaw(next);
    }
  }

  async function makeDraft(text = raw) {
    if (needFormat() || !patient || !template) return;
    if (text.trim().length < 3) return setError("Dictate or type the note first.");
    setBusy("draft");
    setError(null);
    const res = await fetch("/api/nursing/draft", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ patientId: patient.id, templateId: template.id, text }) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = res?.ok ? ((await res.json()) as Draft) : null;
    setBusy(null);
    if (!data) return setError("Could not make the draft. Check the words and try again.");
    setDraft({ values: data.values, unclear: data.unclear, engine: data.engine });
  }

  async function approve() {
    if (!patient || !template || !draft) return;
    setBusy("save");
    setError(null);
    const res = await fetch("/api/nursing/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ patientId: patient.id, templateId: template.id, patientType: ptype, text: raw, values: draft.values }) }).catch(() => null);
    if (goToLoginIfSignedOut(res)) return;
    const data = (await res?.json().catch(() => null)) as { id?: string; createdAt?: string; error?: string } | null;
    setBusy(null);
    if (!res?.ok || !data?.id) return setError(data?.error ?? "Could not save. Try again.");
    const vals = Object.fromEntries(Object.entries(draft.values).filter(([, v]) => v.trim()));
    setSaved({ id: data.id, templateId: template.id, patientType: ptype, author: "you", rawText: raw, fields: vals, scores: scoresFor(template, vals), warnings: warningsFor(template, vals), createdAt: data.createdAt ?? new Date().toISOString() });
    setDraft(null);
    setRaw("");
    router.refresh();
  }

  const live = draft && template ? { scores: scoresFor(template, draft.values), warnings: warningsFor(template, draft.values) } : null;
  const setVal = (k: string, v: string) => setDraft((d) => (d ? { ...d, values: { ...d.values, [k]: v } } : d));

  return (
    <div className="space-y-5">
      <Stepper steps={STEPS} current={step} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">

      {/* 1. Patient */}
      <Card className="p-5">
        <h2 className="flex items-center gap-2 font-bold"><Icon.Users size={18} /> 1. Patient</h2>
        {patient ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-lg font-semibold">{patient.name}</span>
            <Chip>ID {patient.shortId}</Chip>
            <span className="text-sm text-muted">{patient.detail}</span>
            {patient.allergies.length ? <Chip tone="red">Allergy: {patient.allergies.join(", ")}</Chip> : null}
            <Button kind="secondary" className="ml-auto" onClick={() => { setPatientId(null); setTemplateId(null); setDraft(null); setSaved(null); }}>Change</Button>
          </div>
        ) : (
          <>
            <label className="mt-3 block text-sm font-semibold" htmlFor="pq">Search by name or patient ID</label>
            <input id="pq" className={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. Meena or 0000-1002" autoComplete="off" />
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {matches.map((p) => (
                <li key={p.id}>
                  <button type="button" className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left hover:bg-paper" onClick={() => pickPatient(p)}>
                    <span className="font-medium">{p.name}</span>
                    <span className="text-xs text-muted">ID {p.shortId}</span>
                    <span className="ml-auto text-xs text-muted">{p.detail}</span>
                  </button>
                </li>
              ))}
              {matches.length === 0 ? <li className="px-3 py-2 text-sm text-muted">No patient found. New patients are added from &quot;New discharge&quot;.</li> : null}
            </ul>
          </>
        )}
      </Card>

      {/* 2. Type and format */}
      {patient ? (
        <div ref={formatRef}>
          {template ? (
            <Card className="flex flex-wrap items-center gap-3 p-4">
              <span className="grid size-9 place-items-center rounded-full bg-brand/10 text-brand"><Icon.Sheet size={18} /></span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold tracking-wide text-muted uppercase">Report format</span>
                <span className="block font-semibold">{template.title}</span>
              </span>
              <Button kind="secondary" className="ml-auto" onClick={() => { setTemplateId(null); setDraft(null); }}>Change format</Button>
            </Card>
          ) : (
            <Card className={cx("p-5", nudge && "ring-2 ring-amber-flag")}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="flex items-center gap-2 font-bold"><Icon.Sheet size={18} /> 2. Report format</h2>
                <label className="text-sm font-medium">
                  <span className="sr-only">Patient type / illness</span>
                  <select id="ptype" className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm" value={ptype} onChange={(e) => { setPtype(e.target.value as PatientType); setTemplateId(null); setDraft(null); setGroup("suggested"); }}>
                    {PATIENT_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </label>
              </div>
              {nudge ? <div className="mt-3"><Banner tone="amber" title="Select the report format first">Pick what kind of report this is, then dictate. The right fields are filled only when the format is chosen.</Banner></div> : null}

              {suggested.length ? (
                <>
                  <p className="mt-4 text-xs font-semibold tracking-wide text-muted uppercase">Suggested for this patient</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-3">
                    {suggested.map((t, i) => (
                      <button key={t.id} type="button" onClick={() => { setTemplateId(t.id); setDraft(null); setNudge(false); }}
                        className={cx("rounded-xl border-2 p-3 text-left transition hover:border-brand hover:bg-brand/5", i === 0 ? "border-brand/50 bg-brand/5" : "border-line")}>
                        <span className="flex items-center gap-2 text-sm font-bold">{t.title}{i === 0 ? <Chip tone="brand">Best fit</Chip> : null}</span>
                        <span className="mt-1 line-clamp-2 block text-xs text-muted">{t.purpose}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm sm:w-60" value={fq} onChange={(e) => setFq(e.target.value)} placeholder="Search all 31 formats…" aria-label="Search formats" />
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="Format groups">
                  {[{ id: "suggested", label: "More for this patient" }, ...FORMAT_GROUPS].map((g) => (
                    <button key={g.id} type="button" role="tab" aria-selected={!fq && group === g.id} onClick={() => { setGroup(g.id); setFq(""); }}
                      className={cx("rounded-full px-3 py-1 text-xs font-semibold transition", !fq && group === g.id ? "bg-ink text-white" : "bg-paper text-muted hover:text-ink")}>
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="mt-3 grid gap-1 sm:grid-cols-2">
                {shown.map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => { setTemplateId(t.id); setDraft(null); setNudge(false); }} className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left hover:bg-paper">
                      <Icon.ChevronRight size={16} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{t.title}</span>
                        <span className="block truncate text-xs text-muted">{t.purpose}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {shown.length === 0 ? <li className="px-3 py-2 text-sm text-muted">No format matches “{fq}”.</li> : null}
              </ul>
            </Card>
          )}
        </div>
      ) : null}

      {/* 3. Dictate */}
      {patient ? (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-bold"><Icon.Mic size={18} /> 3. Dictate {template ? <span className="font-normal text-muted">· {template.title}</span> : null}</h2>
          {!template ? (
            <button type="button" onClick={needFormat} className="mt-3 w-full rounded-xl border-2 border-dashed border-amber-flag/60 bg-amber-50 p-4 text-left text-sm text-amber-flag">
              <b>Choose a report format above before dictating.</b> Tap here to go to the formats.
            </button>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">
                Speak naturally, e.g. &ldquo;BP 120 by 80, pulse 88, temperature 99.4, SpO2 97 on room air, wound clean and dry, doctor informed&rdquo;. Say <b>&quot;done report&quot;</b> at the end, or press Make draft.
              </p>
              <details className="mt-2 text-xs text-muted">
                <summary className="cursor-pointer font-semibold">What to say ({template.sections.flatMap((s) => s.fields).length} fields)</summary>
                <div className="mt-2 space-y-1.5">
                  {template.sections.map((sec) => (
                    <p key={sec.title}><b className="text-ink">{sec.title}:</b> {sec.fields.map((f: Field) => f.label).join(" · ")}</p>
                  ))}
                </div>
              </details>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {wispr ? <WisprMic disabled={busy !== null} onText={addSpoken} /> : null}
                <SpeechMic disabled={busy !== null} onText={addSpoken} />
                <button type="button" disabled={busy !== null} onClick={() => setRaw(demoNote(template.id))} className="text-sm font-semibold text-brand hover:underline disabled:opacity-50">
                  Fill demo values
                </button>
              </div>
              <textarea className={cx(input, "min-h-36")} value={raw} onChange={(e) => setRaw(e.target.value)} aria-label="Dictated note" placeholder="Dictated words appear here. You can also type." />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => void makeDraft()} disabled={busy !== null || raw.trim().length < 3}>
                  {busy === "draft" ? <Spinner /> : <Icon.Sparkle size={18} />} Make draft
                </Button>
              </div>
            </>
          )}
          {error ? <div className="mt-3"><Banner tone="red" title={error} /></div> : null}
        </Card>
      ) : null}

      {/* 4. Preview and approve */}
      {draft && template && patient ? (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 font-bold"><Icon.CheckCircle size={18} /> 4. Check the draft, then approve</h2>
          <p className="mt-1 text-sm text-muted">Filled {draft.engine === "rules" ? "by the app's rules" : "by AI and checked by the app's rules"}. Check every field; change anything that is wrong. Empty fields stay empty.</p>
          {live && live.warnings.length ? <div className="mt-3"><Banner tone="red" title="Needs attention">{live.warnings.join(" · ")}</Banner></div> : null}
          {draft.unclear.length ? <div className="mt-3"><Banner tone="amber" title="Please check">{draft.unclear.join(" · ")}</Banner></div> : null}
          {live && live.scores.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {live.scores.map((s) => <Chip key={s.label} tone={s.tone === "neutral" ? "neutral" : s.tone}>{s.label}: {s.value}{s.note ? ` · ${s.note}` : ""}</Chip>)}
            </div>
          ) : null}
          <div className="mt-4 space-y-5">
            {template.sections.map((s) => (
              <fieldset key={s.title}>
                <legend className="text-xs font-bold tracking-wide text-muted uppercase">{s.title}</legend>
                <div className="mt-1 grid gap-3 sm:grid-cols-2">
                  {s.fields.map((f) => (
                    <label key={f.key} className={cx("block text-sm font-medium", f.kind === "text" && "sm:col-span-2")}>
                      {f.label} {f.unit ? <span className="text-muted">({f.unit})</span> : null}
                      {f.kind === "choice" ? (
                        <select className={input} value={draft.values[f.key] ?? ""} onChange={(e) => setVal(f.key, e.target.value)}>
                          <option value="">Not said</option>
                          {f.options!.map((o) => <option key={o.label} value={o.label}>{o.label}</option>)}
                        </select>
                      ) : f.kind === "text" ? (
                        <textarea className={cx(input, "min-h-16", draft.values[f.key] && "border-brand/40 bg-brand/5")} value={draft.values[f.key] ?? ""} onChange={(e) => setVal(f.key, e.target.value)} />
                      ) : (
                        <input className={cx(input, draft.values[f.key] && "border-brand/40 bg-brand/5")} value={draft.values[f.key] ?? ""} onChange={(e) => setVal(f.key, e.target.value)} inputMode={f.kind === "number" && f.key !== "temp" ? "decimal" : "text"} placeholder={f.kind === "bp" ? "120/80" : ""} />
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={() => void approve()} disabled={busy !== null}>{busy === "save" ? <Spinner /> : <Icon.Check size={18} />} Approve and save</Button>
            <Button kind="secondary" onClick={() => printReport({ id: "draft", templateId: template.id, patientType: ptype, author: null, rawText: raw, fields: draft.values, scores: live?.scores ?? [], warnings: live?.warnings ?? [], createdAt: new Date().toISOString() }, { ...patient, diagnosis: patient.detail }, hospitalName, true)}>
              <Icon.File size={18} /> Print draft
            </Button>
            <Button kind="secondary" onClick={() => setDraft(null)}>Back to dictation</Button>
          </div>
        </Card>
      ) : null}

      {saved && patient ? (
        <Card className="p-5">
          <Banner tone="brand" title={`Saved to ${patient.name}'s record`}>It is on the patient page and in today&apos;s reports.</Banner>
          <div className="mt-3"><ReportCard r={saved} patient={{ ...patient, diagnosis: patient.detail }} hospitalName={hospitalName} /></div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`/patients/${patient.id}`} className="text-sm font-semibold text-brand hover:underline">Open patient page</Link>
            <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => { setSaved(null); setTemplateId(null); }}>New report for this patient</button>
          </div>
        </Card>
      ) : null}

      </div>

      {/* Side panel: the patient at a glance, or the ward's latest reports. */}
      <aside className="space-y-4 lg:sticky lg:top-20">
        {patient ? (
          <Card className="p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">Patient</p>
            <p className="mt-1 text-lg font-bold">{patient.name}</p>
            <p className="text-sm text-muted">ID {patient.shortId} · {patient.detail}</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className={cx("rounded-lg px-3 py-2", patient.allergies.length ? "bg-red-50 text-red-flag" : "bg-paper")}>
                <dt className="text-xs font-semibold uppercase">Allergies</dt>
                <dd>{patient.allergies.join(", ") || "Not recorded"}</dd>
              </div>
              <div className="rounded-lg bg-paper px-3 py-2">
                <dt className="text-xs font-semibold text-muted uppercase">Long-term illnesses</dt>
                <dd>{patient.conditions.join(", ") || "None recorded"}</dd>
              </div>
              <div className="rounded-lg bg-paper px-3 py-2">
                <dt className="text-xs font-semibold text-muted uppercase">Diet</dt>
                <dd>{patient.diet.join(", ") || "Not recorded"}</dd>
              </div>
            </dl>
            <Link href={`/patients/${patient.id}?tab=chart`} className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Day-by-day chart →</Link>
            {patientRecent.length ? (
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-xs font-semibold tracking-wide text-muted uppercase">Earlier reports</p>
                <ul className="mt-1 divide-y divide-line">
                  {patientRecent.slice(0, 5).map((r) => <MiniRow key={r.id} r={r} patient={patient} hospitalName={hospitalName} />)}
                </ul>
              </div>
            ) : null}
          </Card>
        ) : null}
        {recent.length ? (
          <Card className="p-4">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">Latest on the ward</p>
            <ul className="mt-1 divide-y divide-line">
              {recent.slice(0, 8).map((r) => {
                const p = patients.find((x) => x.id === r.patientId);
                return p ? <MiniRow key={r.id} r={r} patient={p} hospitalName={hospitalName} showName /> : null;
              })}
            </ul>
          </Card>
        ) : null}
      </aside>
      </div>
    </div>
  );
}

function MiniRow({ r, patient, hospitalName, showName = false }: { r: SavedReport; patient: StudioPatient; hospitalName: string; showName?: boolean }) {
  const t = templateById(r.templateId);
  const news = r.scores.find((x) => x.label.startsWith("NEWS2"));
  return (
    <li className="flex items-center gap-2 py-2 text-sm">
      <span className="min-w-0 flex-1">
        {showName ? <Link href={`/patients/${patient.id}?tab=chart`} className="block truncate font-semibold hover:text-brand">{patient.name}</Link> : null}
        <span className={cx("block truncate", showName ? "text-xs text-muted" : "font-medium")}>{t?.title ?? r.templateId}</span>
        <span className="block text-xs text-muted">{when(r.createdAt)}</span>
      </span>
      {news ? <Chip tone={news.tone === "neutral" ? "neutral" : news.tone}>NEWS2 {news.value}</Chip> : r.warnings.length ? <Chip tone="red">!</Chip> : null}
      <button type="button" title="Print" aria-label={`Print ${t?.title ?? "report"}`} onClick={() => printReport(r, { ...patient, diagnosis: patient.detail }, hospitalName)} className="rounded-lg p-1.5 text-muted hover:bg-paper hover:text-ink">
        <Icon.File size={16} />
      </button>
    </li>
  );
}
