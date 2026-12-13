import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { ButtonLink, Card, Chip, PageHeader, SectionTitle, type Tone } from "@/app/components/ui";
import { slotLabel } from "@/lib/appointments/slots";
import { requireStaffPage } from "@/lib/auth/guard";
import { features } from "@/lib/config/env";
import { LANGUAGE_INFO as LANGUAGE } from "@/lib/config/constants";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { patientHistory, type PatientHistory } from "@/lib/db/history";
import { saltsOf } from "@/lib/text/formulary";
import { allergyWarnings } from "@/lib/text/dose-guard";
import { conditionLabel, dayAfterDischarge } from "@/lib/text/condition";
import { courseEndIso, friendlyDate, SLOTS } from "@/lib/text/medicine-chart";
import { doseSlots, familyAmount } from "@/lib/text/patient-dose";
import { maskPhone } from "@/lib/text/normalize";
import { recoveryStage, recoveryWave, STAGES, trendWord, type WavePoint } from "@/lib/text/recovery";
import { AppointmentActions } from "../../dashboard/appointment-actions";
import { NurseNotes } from "./nurse-notes";
import { ReportCard } from "../../nursing/report-view";
import { listNurseReports } from "@/lib/nursing/store";
import { patientShortId } from "@/lib/nursing/templates";
import { getHospital } from "@/lib/db/hospital";
import { getOutcome, OUTCOMES } from "@/lib/db/outcome";
import { listPatientFiles } from "@/lib/db/files";
import { OutcomeCard } from "./outcome-card";
import { buildFlowsheet } from "@/lib/nursing/flowsheet";
import { FlowsheetView } from "../../nursing/flowsheet-view";
import { FollowUpPlan } from "./followup-plan";

export const metadata = { title: "Patient" };

function requestTime(): number {
  return Date.now();
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const LEVEL_TONE: Record<string, Tone> = { green: "green", amber: "amber", red: "red" };
const LEVEL_WORD: Record<string, string> = { green: "Doing well", amber: "Watch", red: "Red: call" };

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "followup", label: "Follow-up plan" },
  { id: "chart", label: "Nurse chart" },
  { id: "care", label: "Medicines and visits" },
  { id: "notes", label: "Notes and timeline" },
] as const;
type TabId = (typeof TABS)[number]["id"];
const VITAL_KEYS = ["temp", "pulse", "rr", "bp", "spo2", "pain", "grbs", "urine", "platelets", "hct"];

export default async function PatientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const askedTab = (await searchParams).tab;
  const tab: TabId = TABS.some((t) => t.id === askedTab) ? (askedTab as TabId) : "overview";
  const [h, reports, hospitalName, outcome, files] = await Promise.all([patientHistory(staff, id), listNurseReports(staff, { patientId: id }), getHospital(staff).then((x) => x.name).catch(() => ""), getOutcome(staff, id), listPatientFiles(staff, id)]);
  if (!h) notFound();
  const now = requestTime();
  const { patient: p } = h;
  const plan = [...h.plans].reverse().find((x) => x.approvedAt) ?? h.plans.at(-1) ?? null;
  const fields = plan?.fields ?? null;
  const day = dayAfterDischarge(p.discharge_date, now);
  const schedule = scheduleFor(p.procedure, fields);
  const wave = recoveryWave(h.checkins);
  const meds = fields?.medicines ?? [];
  const lastDay = Math.max(14, schedule.at(-1) ?? 0, ...meds.map((m) => m.days ?? 0).filter((d) => d <= 60));
  const openRed = h.flags.some((f) => !f.called_at && f.level === "red");
  const stage = openRed ? { label: "Needs a call", index: Math.min(recoveryStage(day, lastDay).index, 3) } : recoveryStage(day, lastDay);
  const clashes = fields ? allergyWarnings(fields.medicines.map((m) => ({ ...m, name: `${m.name} ${saltsOf(m.name).join(" ")}` })), fields.allergies).map((c) => ({ ...c, name: fields.medicines[c.index]?.name ?? c.name })) : [];
  const openFlags = h.flags.filter((f) => !f.called_at);
  const sheet = buildFlowsheet(reports.map((r) => ({ id: r.id, templateId: r.template_id, author: r.author_name, fields: r.fields, scores: r.scores, warnings: r.warnings, createdAt: r.created_at })));
  const lastCol = sheet.columns.length - 1;
  const latest = sheet.groups
    .flatMap((g) => g.rows)
    .filter((r) => VITAL_KEYS.includes(r.key) || r.key === "score:NEWS2")
    .map((r) => ({ label: r.label, value: r.cells[lastCol]?.value ?? "", flag: r.cells[lastCol]?.flag ?? null }))
    .filter((v) => v.value);
  const chartPatient = {
    name: p.display_name,
    shortId: patientShortId(p.id),
    diagnosis: conditionLabel(p.procedure, fields),
    discharged: friendlyDate(p.discharge_date, "en-IN"),
    allergies: fields?.allergies ?? [],
    conditions: fields?.conditions ?? [],
    diet: fields?.diet ?? [],
  };

  return (
    <main className="space-y-6">
      <PageHeader
        eyebrow={`Day ${day} at home · ${conditionLabel(p.procedure, fields)}`}
        title={p.display_name}
        meta={
          <>
            <span>{LANGUAGE[p.language].label}</span>
            <span className="font-mono tabular-nums">{maskPhone(p.phone_e164)}</span>
            <span>Discharged {friendlyDate(p.discharge_date, "en-IN", true)}</span>
          </>
        }
        action={
          <ButtonLink href={`/confirm/${p.id}`} kind="secondary">
            <Icon.File size={18} /> Plan and print
          </ButtonLink>
        }
      />

      {/* Pinned: what every clinician must see first. */}
      <section aria-label="Pinned" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Pinned
          title="Allergies"
          icon={<Icon.Alert size={16} />}
          items={fields?.allergies ?? []}
          empty="Not recorded: ask the patient"
          tone="red"
          extra={clashes.map((c) => `Clash: ${c.name}`)}
        />
        <Pinned title="Long-term illnesses" icon={<Icon.Activity size={16} />} items={fields?.conditions ?? []} empty="None recorded" />
        <Pinned title="Food and diet" icon={<Icon.Note size={16} />} items={fields?.diet ?? []} empty="Not recorded" />
        <Pinned
          title="Open problems"
          icon={<Icon.Shield size={16} />}
          items={openFlags.flatMap((f) => f.evidence?.reasons ?? [f.level === "red" ? "Red check-in" : "Amber check-in"])}
          empty="None open"
          tone={openFlags.some((f) => f.level === "red") ? "red" : openFlags.length ? "amber" : undefined}
        />
      </section>

      <nav aria-label="Patient sections" className="sticky top-16 z-20 -mx-1 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white/95 p-1 backdrop-blur print:hidden">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/patients/${p.id}${t.id === "overview" ? "" : `?tab=${t.id}`}`}
            scroll={false}
            aria-current={tab === t.id ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold whitespace-nowrap transition ${tab === t.id ? "bg-brand text-white" : "text-muted hover:bg-paper hover:text-ink"}`}
          >
            {t.label}
            {t.id === "chart" && reports.length ? <span className={`rounded-full px-1.5 text-xs ${tab === t.id ? "bg-white/20" : "bg-paper"}`}>{reports.length}</span> : null}
            {t.id === "notes" && h.notes.length ? <span className={`rounded-full px-1.5 text-xs ${tab === t.id ? "bg-white/20" : "bg-paper"}`}>{h.notes.length}</span> : null}
          </Link>
        ))}
      </nav>

      {tab === "overview" ? (
        <div className="space-y-6">
          {latest.length ? (
            <Card className="p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">Latest observations</p>
                <Link href={`/patients/${p.id}?tab=chart`} className="text-sm font-semibold text-brand hover:underline">Day-by-day chart →</Link>
              </div>
              <p className="text-xs text-muted">{sheet.columns.at(-1)!.dateLabel}, {sheet.columns.at(-1)!.time} · {sheet.columns.at(-1)!.format}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {latest.map((v) => (
                  <div key={v.label} className={`rounded-xl px-3 py-2 ${v.flag === "high" ? "bg-red-50 text-red-flag" : v.flag === "low" ? "bg-blue-50 text-blue-700" : "bg-paper"}`}>
                    <dt className="text-xs text-muted">{v.label}</dt>
                    <dd className="text-lg font-bold tabular-nums">{v.value}{v.flag === "high" ? " ▲" : v.flag === "low" ? " ▼" : ""}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          ) : null}
          <section aria-labelledby="recovery" className="space-y-3">
            <div id="recovery">
              <SectionTitle icon={<Icon.Activity size={18} />}>Recovery</SectionTitle>
            </div>
            <Card className="space-y-5 p-5">
              <StageSlider index={stage.index} label={stage.label} day={day} lastDay={lastDay} alert={openRed} />
              <Wave points={wave} days={schedule} />
              <p className="text-xs text-muted">
                Each answered check-in moves the line: doing well steps up, watch stays flat, red steps down. Trend: <b>{trendWord(wave)}</b>. Built from the family&apos;s
                answers and the clinician rules; it is not a clinical score and never fills a missed day.
              </p>
            </Card>
          </section>
          <OutcomeCard
            patientId={p.id}
            closed={p.status === "closed"}
            options={OUTCOMES}
            outcome={outcome ? { label: OUTCOMES.find((o) => o.id === outcome.outcome)?.label ?? outcome.outcome, note: outcome.note, closedAt: outcome.closedAt } : null}
          />
        </div>
      ) : null}

      {tab === "followup" ? (
        <FollowUpPlan
          patientId={p.id}
          procedure={p.procedure}
          status={p.status}
          language={p.language}
          dischargeIso={p.discharge_date}
          today={day}
          schedule={schedule}
          fields={fields}
          checkins={h.checkins}
        />
      ) : null}

      {tab === "chart" ? (
        <section aria-labelledby="chart-title" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div id="chart-title">
              <SectionTitle icon={<Icon.Sheet size={18} />} count={reports.length}>Observation chart (day by day)</SectionTitle>
            </div>
            <ButtonLink href={`/nursing?patient=${p.id}`}>
              <Icon.Mic size={18} /> New nurse report
            </ButtonLink>
          </div>
          {reports.length ? (
            <>
              <FlowsheetView sheet={sheet} patient={chartPatient} hospitalName={hospitalName} />
              <details className="group rounded-2xl border border-line bg-white">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                  Individual reports ({reports.length}) <span className="text-sm font-normal text-muted group-open:hidden">show</span>
                </summary>
                <div className="space-y-2 border-t border-line p-3">
                  {reports.map((r) => (
                    <ReportCard key={r.id} r={{ id: r.id, templateId: r.template_id, patientType: r.patient_type, author: r.author_name, rawText: r.raw_text, fields: r.fields, scores: r.scores, warnings: r.warnings, createdAt: r.created_at }} patient={chartPatient} hospitalName={hospitalName} />
                  ))}
                </div>
              </details>
            </>
          ) : (
            <Card className="p-6 text-center text-sm text-muted">
              No nurse reports yet. Each saved report becomes a column here, so vitals, fluids and scores can be read across the days.
            </Card>
          )}
        </section>
      ) : null}

      {tab === "care" ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="meds" className="space-y-3">
              <div id="meds">
                <SectionTitle icon={<Icon.Pill size={18} />} count={fields?.medicines.length ?? 0}>
                  Medicines
                </SectionTitle>
              </div>
              <Medicines h={h} dischargeIso={fields?.dischargeDate ?? p.discharge_date} day={day} />
            </section>

            <section aria-labelledby="visits" className="space-y-3">
              <div id="visits">
                <SectionTitle icon={<Icon.Calendar size={18} />}>Visits</SectionTitle>
              </div>
              <Card className="divide-y divide-line overflow-hidden text-sm">
                {fields?.followUpDate ? (
                  <div className="px-4 py-3">
                    <span className="font-semibold">Follow-up in plan:</span> {friendlyDate(fields.followUpDate, "en-IN", true)}
                    {fields.followUpWith ? `, ${fields.followUpWith}` : ""}
                  </div>
                ) : null}
                {h.appointments.length === 0 ? <p className="px-4 py-3 text-muted">No booked visits. Families can book by WhatsApp voice or text.</p> : null}
                {h.appointments.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
                    <span className="font-semibold tabular-nums">{slotLabel(a.starts_at, "en-IN")}</span>
                    <span className="text-muted">{a.doctor ?? "OPD"}</span>
                    <span className="ml-auto">
                      <Chip tone={a.status === "cancelled" || a.status === "no_show" ? "neutral" : a.status === "done" ? "green" : "brand"}>{a.status.replace("_", "-")}</Chip>
                    </span>
                    {a.status === "booked" || a.status === "confirmed" ? <AppointmentActions id={a.id} status={a.status} /> : null}
                  </div>
                ))}
                {h.earlier.length ? (
                  <div className="px-4 py-3">
                    <p className="font-semibold">Earlier stays (same phone)</p>
                    <ul className="mt-1 space-y-1">
                      {h.earlier.map((e) => (
                        <li key={e.id}>
                          <Link href={`/patients/${e.id}`} className="text-brand hover:underline">
                            {friendlyDate(e.discharge_date, "en-IN")}: {e.procedure === "c-section" ? "C-section" : e.procedure}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </Card>
            </section>
          </div>
          {files.length ? (
            <Card className="p-5">
              <p className="flex items-center gap-2 font-bold"><Icon.File size={18} /> Documents</p>
              <ul className="mt-2 space-y-1 text-sm">
                {files.map((f) => (
                  <li key={f.name}>
                    {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">{f.label}</a> : <span>{f.label}</span>}
                    {f.createdAt ? <span className="text-muted"> · {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(f.createdAt))}</span> : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}

      {tab === "notes" ? (
        <div className="space-y-6">
          <NurseNotes
            patientId={p.id}
            patientName={p.display_name}
            wispr={features.wisprStt}
            notes={h.notes.map((n) => ({ id: n.id, author: n.author_name, rawText: n.raw_text, report: n.report, createdAt: n.created_at }))}
          />
          <section aria-labelledby="timeline" className="space-y-3">
            <div id="timeline">
              <SectionTitle icon={<Icon.Clock size={18} />}>Timeline</SectionTitle>
            </div>
            <Card className="p-5">
              <ol className="relative space-y-4 border-l border-line pl-5">
                {timeline(h).map((e, i) => (
                  <li key={i} className="relative">
                    <span className={`absolute -left-[25px] mt-1.5 size-2.5 rounded-full ring-4 ring-white ${DOT[e.tone]}`} aria-hidden />
                    <p className="text-xs text-muted tabular-nums">{fmt(e.at)}</p>
                    <p className="text-sm">
                      <span className="font-semibold">{e.title}</span>
                      {e.detail ? <span className="text-muted"> · {e.detail}</span> : null}
                    </p>
                  </li>
                ))}
              </ol>
            </Card>
          </section>
        </div>
      ) : null}
    </main>
  );
}

const DOT: Record<Tone, string> = { red: "bg-red-flag", amber: "bg-amber-flag", green: "bg-green-flag", brand: "bg-brand", neutral: "bg-line" };

function Pinned({ title, icon, items, empty, tone, extra = [] }: { title: string; icon: ReactNode; items: string[]; empty: string; tone?: "red" | "amber"; extra?: string[] }) {
  const has = items.length + extra.length > 0;
  return (
    <Card className={`p-4 ${has && tone === "red" ? "ring-red-flag/40 bg-red-50/60" : has && tone === "amber" ? "bg-amber-50/60" : ""}`}>
      <h3 className={`flex items-center gap-2 text-sm font-bold ${has && tone === "red" ? "text-red-flag" : ""}`}>
        {icon} {title}
      </h3>
      {has ? (
        <ul className="mt-2 space-y-1 text-sm">
          {[...extra, ...items].map((x, i) => (
            <li key={i} className={i < extra.length ? "font-semibold text-red-flag" : ""}>
              {x}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      )}
    </Card>
  );
}

function StageSlider({ index, label, day, lastDay, alert }: { index: number; label: string; day: number; lastDay: number; alert: boolean }) {
  const pct = Math.min(100, Math.round((Math.min(day, lastDay) / Math.max(lastDay, 1)) * 100));
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className={`font-semibold ${alert ? "text-red-flag" : ""}`}>{label}</span>
        <span className="text-muted tabular-nums">
          Day {day} of {lastDay}-day follow-up
        </span>
      </div>
      <div className="relative mt-2 h-2 rounded-full bg-paper" role="meter" aria-valuemin={0} aria-valuemax={lastDay} aria-valuenow={Math.min(day, lastDay)} aria-label="Follow-up progress">
        <div className={`h-2 rounded-full ${alert ? "bg-red-flag" : "bg-brand"}`} style={{ width: `${pct}%` }} />
        <span className={`absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${alert ? "bg-red-flag" : "bg-brand"}`} style={{ left: `${pct}%` }} />
      </div>
      <div className="mt-1.5 grid grid-cols-5 text-[11px] text-muted">
        {STAGES.map((s, i) => (
          <span key={s} className={`${i === index ? "font-semibold text-ink" : ""} ${i === 0 ? "text-left" : i === 4 ? "text-right" : "text-center"}`}>
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

const POINT: Record<WavePoint["level"], { fill: string; word: string }> = {
  start: { fill: "var(--color-muted, #64748b)", word: "Discharged" },
  green: { fill: "var(--color-green-flag, #15803d)", word: "Doing well (up)" },
  amber: { fill: "var(--color-amber-flag, #b45309)", word: "Watch (flat)" },
  red: { fill: "var(--color-red-flag, #b91c1c)", word: "Red (down)" },
};

/** Step line of the recovery score over check-in days. One series, so no legend; points carry words in their tooltip. */
function Wave({ points, days }: { points: WavePoint[]; days: number[] }) {
  if (points.length < 2) return <p className="rounded-lg bg-paper px-3 py-6 text-center text-sm text-muted">No check-in answered yet. The wave starts with the first reply.</p>;
  const W = 640, H = 170, L = 34, R = 16, T = 14, B = 26;
  const maxDay = Math.max(...days, points.at(-1)!.day, 1);
  const vals = points.map((p) => p.value);
  const top = Math.max(1, ...vals), bottom = Math.min(-1, ...vals);
  const x = (d: number) => L + (d / maxDay) * (W - L - R);
  const y = (v: number) => T + ((top - v) / (top - bottom)) * (H - T - B);
  let d = `M ${x(points[0]!.day)} ${y(points[0]!.value)}`;
  for (const pt of points.slice(1)) d += ` C ${x(pt.day) - 18} ${y(points[points.indexOf(pt) - 1]!.value)}, ${x(pt.day) - 8} ${y(pt.value)}, ${x(pt.day)} ${y(pt.value)}`;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto max-h-56 w-full" role="img" aria-label={`Recovery wave: ${points.slice(1).map((p) => `day ${p.day} ${POINT[p.level].word}`).join(", ")}`}>
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity={0.15} strokeDasharray="4 4" />
        <text x={L - 6} y={y(0) + 4} textAnchor="end" fontSize="10" fill="currentColor" opacity={0.5}>
          start
        </text>
        {days.map((dd) => (
          <text key={dd} x={x(dd)} y={H - 8} textAnchor="middle" fontSize="10" fill="currentColor" opacity={0.55}>
            Day {dd}
          </text>
        ))}
        <path d={d} fill="none" stroke="var(--color-brand, #0f766e)" strokeWidth={2} strokeLinecap="round" />
        {points.map((pt, i) => (
          <g key={i}>
            <circle cx={x(pt.day)} cy={y(pt.value)} r={12} fill="transparent">
              <title>{pt.level === "start" ? "Discharge day" : `Day ${pt.day}: ${POINT[pt.level].word}`}</title>
            </circle>
            <circle cx={x(pt.day)} cy={y(pt.value)} r={5} fill={POINT[pt.level].fill} stroke="white" strokeWidth={2} pointerEvents="none" />
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-3 text-xs text-muted">
        {points.slice(1).map((pt) => (
          <span key={pt.day}>
            Day {pt.day}: <b className="text-ink">{POINT[pt.level].word}</b>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function Medicines({ h, dischargeIso, day }: { h: PatientHistory; dischargeIso: string; day: number }) {
  const plan = [...h.plans].reverse().find((x) => x.approvedAt) ?? h.plans.at(-1);
  const meds = plan?.fields.medicines ?? [];
  if (!meds.length) return <Card className="p-4 text-sm text-muted">No medicines in the plan.</Card>;
  const taken = h.doses.filter((d) => d.response === "taken").length;
  const missed = h.doses.filter((d) => d.response === "missed").length;
  const silent = h.doses.filter((d) => !d.response).length;
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-paper text-left text-xs text-muted">
          <tr>
            <th className="px-3 py-2 font-semibold">Medicine</th>
            <th className="px-2 py-2 text-center font-semibold">Morning</th>
            <th className="px-2 py-2 text-center font-semibold">Afternoon</th>
            <th className="px-2 py-2 text-center font-semibold">Night</th>
            <th className="px-3 py-2 font-semibold">Until</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {meds.map((m, i) => {
            const slots = doseSlots(m.frequency);
            const end = courseEndIso(dischargeIso, m.days);
            const over = m.days !== null && day > m.days;
            return (
              <tr key={i} className={over ? "text-muted" : ""}>
                <td className="px-3 py-2">
                  <span className="font-semibold">{m.name}</span>
                  {m.dose ? <span className="text-muted"> {m.dose}</span> : null}
                  {!slots && m.frequency ? <span className="block text-xs text-muted">{m.frequency}</span> : null}
                </td>
                {SLOTS.map((s, k) => (
                  <td key={s} className="px-2 py-2 text-center tabular-nums">
                    {slots ? (slots[k] ? familyAmount(m, "en-IN") : "–") : ""}
                  </td>
                ))}
                <td className="px-3 py-2 text-xs">{end ? `${friendlyDate(end, "en-IN")}${over ? " (done)" : ""}` : "Ongoing"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-line px-3 py-2 text-xs text-muted">
        Reminder replies: <b className="text-green-flag">{taken} taken</b> · <b className="text-red-flag">{missed} not taken</b> · {silent} no reply. A tap is what the family
        says, not proof the dose was swallowed.
      </p>
    </Card>
  );
}

type Event = { at: string; title: string; detail?: string; tone: Tone };

function timeline(h: PatientHistory): Event[] {
  const ev: Event[] = [];
  for (const e of h.earlier) ev.push({ at: `${e.discharge_date}T06:00:00Z`, title: "Earlier stay discharged", detail: e.procedure, tone: "neutral" });
  ev.push({ at: `${h.patient.discharge_date}T06:00:00Z`, title: "Discharged home", detail: conditionLabel(h.patient.procedure, h.plans.at(-1)?.fields), tone: "brand" });
  for (const pl of h.plans) {
    ev.push({ at: pl.createdAt, title: "Plan drafted", detail: `from ${pl.source}`, tone: "neutral" });
    if (pl.approvedAt) ev.push({ at: pl.approvedAt, title: "Plan approved by staff", tone: "brand" });
  }
  for (const c of h.checkins) {
    ev.push({ at: c.sentAt, title: `Day ${c.day} check-in sent`, tone: "neutral" });
    if (c.completedAt) ev.push({ at: c.completedAt, title: `Day ${c.day} reply`, detail: c.level ? LEVEL_WORD[c.level] : "answered", tone: c.level ? LEVEL_TONE[c.level]! : "neutral" });
  }
  for (const f of h.flags) {
    ev.push({ at: f.created_at, title: f.level === "red" ? "Red alert raised" : "Amber alert raised", detail: f.evidence?.reasons?.join("; "), tone: f.level });
    if (f.escalated_at) ev.push({ at: f.escalated_at, title: "Escalated: no call in time", tone: "red" });
    if (f.acknowledged_at) ev.push({ at: f.acknowledged_at, title: "Alert call answered (pressed 1)", tone: "amber" });
    if (f.called_at) ev.push({ at: f.called_at, title: "Family called by staff", tone: "green" });
  }
  for (const d of h.doses) {
    if (d.response === "missed") ev.push({ at: d.responded_at ?? d.sent_at, title: `${d.slot[0]!.toUpperCase()}${d.slot.slice(1)} dose not taken`, detail: d.medicines.join(", "), tone: "amber" });
  }
  for (const a of h.appointments) ev.push({ at: a.created_at, title: `Visit booked for ${slotLabel(a.starts_at, "en-IN")}`, detail: `${a.source === "whatsapp" ? "by WhatsApp" : "by staff"} · ${a.status}`, tone: "brand" });
  for (const n of h.notes) ev.push({ at: n.created_at, title: "Nurse note", detail: n.report.situation ?? n.raw_text.slice(0, 80), tone: "neutral" });
  return ev.sort((a, b) => a.at.localeCompare(b.at));
}
