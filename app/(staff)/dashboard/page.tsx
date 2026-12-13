import Link from "next/link";
import { Icon } from "@/app/components/icons";
import {
  ButtonLink,
  Card,
  CheckinDots,
  Chip,
  EmptyState,
  Initials,
  PageHeader,
  SectionTitle,
  StatTile,
  type Tone,
} from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { LANGUAGE_INFO as LANGUAGE } from "@/lib/config/constants";
import { dueCheckinDay, type CheckinDay } from "@/lib/checkins/schedule";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { sentCheckinDays } from "@/lib/db/checkins";
import { approvedFieldsByPatient, listPatients } from "@/lib/db/queries";
import { latestLevels, sentCheckins } from "@/lib/db/history";
import { careTypeOf } from "@/lib/agent/care";
import { env } from "@/lib/config/env";
import { SILENT_AFTER_MS, silentDay } from "@/lib/checkins/silent";
import { listAppointments } from "@/lib/appointments/store";
import { slotLabel } from "@/lib/appointments/slots";
import { conditionLabel, dayAfterDischarge } from "@/lib/text/condition";
import type { Level } from "@/lib/triage/types";
import { AppointmentActions } from "./appointment-actions";
import { minutesWaiting } from "@/lib/flags/core";
import { listOpenFlagViews } from "@/lib/flags/flags";
import type { FlagView } from "@/lib/db/types";
import { AutoRefresh, CalledButton, DemoTools, ReplyBox } from "./live";
import { DEMO_SCENARIOS } from "@/lib/demo/canned";
import { Walkthrough } from "./walkthrough";
import { CheckinButton } from "./checkin-button";
import type { PatientRow, PatientStatus } from "@/lib/db/types";
import { maskPhone } from "@/lib/text/normalize";

export const metadata = { title: "Dashboard" };


const STATUS: Record<PatientStatus, { label: string; tone: Tone }> = {
  draft: { label: "Review draft", tone: "amber" },
  approved: { label: "Approved", tone: "brand" },
  onboarded: { label: "At home", tone: "green" },
  needs_explaining: { label: "Explain again", tone: "amber" },
  closed: { label: "Closed", tone: "neutral" },
};

// Request time, read once per render (kept out of the component body for the purity lint).
function requestTime(): number {
  return Date.now();
}

function todayLabel(now: number): string {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(now);
}

export default async function DashboardPage() {
  const staff = await requireStaffPage();
  const [patients, flags] = await Promise.all([listPatients(staff), listOpenFlagViews(staff)]);
  const now = requestTime();
  const ids = patients.map((p) => p.id);
  const [sent, planFields, levels, appointments, sentRows] = await Promise.all([
    sentCheckinDays(staff, ids),
    approvedFieldsByPatient(staff, ids),
    latestLevels(staff, ids),
    listAppointments(staff.hospitalId, { fromIso: new Date(now - 2 * 3600_000).toISOString(), limit: 30 }),
    sentCheckins(staff, ids),
  ]);
  const names = new Map(patients.map((p) => [p.id, p.display_name]));
  const upcoming = appointments.filter((a) => a.status === "booked" || a.status === "confirmed");
  // Health colour: an open flag wins, else the latest answered check-in.
  const openLevel = new Map<string, Level>();
  for (const f of flags) if (f.level === "red" || !openLevel.has(f.patient_id)) openLevel.set(f.patient_id, f.level);
  const healthOf = (id: string): Level | null => openLevel.get(id) ?? levels.get(id) ?? null;
  // Each patient's own check-in days, from their approved plan.
  const scheduleOf = (p: PatientRow) => scheduleFor(p.procedure, planFields.get(p.id) ?? null);
  // High-risk families who didn't answer an early check-in for 24 h (2 min in demo).
  const silentAfter = env.DEMO_MODE ? 2 * 60_000 : SILENT_AFTER_MS;
  const flagged = new Set(flags.map((f) => f.patient_id));
  const silent = patients
    .filter((p) => (p.status === "approved" || p.status === "onboarded") && !flagged.has(p.id))
    .map((p) => ({ p, day: silentDay(careTypeOf(p.procedure, planFields.get(p.id) ?? null), dayAfterDischarge(p.discharge_date, now), sentRows.get(p.id) ?? [], now, silentAfter) }))
    .filter((x): x is { p: PatientRow; day: number } => x.day !== null);
  const red = flags.filter((f) => f.level === "red");
  const amber = flags.filter((f) => f.level === "amber");
  const drafts = patients.filter((p) => p.status === "draft");
  const atHome = patients.filter((p) => p.status !== "draft" && p.status !== "closed");
  const closed = patients.filter((p) => p.status === "closed");
  const rank = (p: PatientRow) => ({ red: 0, amber: 1, green: 3 } as Record<string, number>)[healthOf(p.id) ?? ""] ?? 2;
  const active = [...atHome].sort((a, b) => rank(a) - rank(b) || b.discharge_date.localeCompare(a.discharge_date));
  const row = (p: PatientRow) => (
    <PatientRowView
      key={p.id}
      p={p}
      condition={conditionLabel(p.procedure, planFields.get(p.id))}
      health={healthOf(p.id)}
      day={dayAfterDischarge(p.discharge_date, now)}
      days={scheduleOf(p)}
      due={p.status === "approved" || p.status === "onboarded" ? dueCheckinDay(p.discharge_date, now, sent.get(p.id) ?? [], scheduleOf(p)) : null}
    />
  );

  return (
    <main className="space-y-8">
      <PageHeader
        eyebrow={todayLabel(now)}
        title="Ward dashboard"
        meta={
          <>
            <AutoRefresh />
            <span>Red first · a red case not called in 2 h escalates</span>
          </>
        }
        action={
          <ButtonLink href="/intake">
            <Icon.Plus size={18} /> New discharge
          </ButtonLink>
        }
      />


      {silent.length ? (
        <section aria-label="No reply" className="space-y-2">
          {silent.map(({ p, day: d }) => (
            <Link key={p.id} href={`/patients/${p.id}?tab=followup`} className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-flag/40 bg-amber-50 px-4 py-3 text-sm transition hover:-translate-y-px">
              <Icon.Alert size={18} className="text-amber-flag" />
              <span className="font-semibold">{p.display_name}: no reply to the day {d} check-in for {env.DEMO_MODE ? "2 minutes (demo)" : "24 hours"}.</span>
              <span className="text-muted">{conditionLabel(p.procedure, planFields.get(p.id))} · high-risk days. Call the family.</span>
            </Link>
          ))}
        </section>
      ) : null}

      {flags.length ? (
        <section aria-labelledby="needs-you" className="space-y-3">
          <div id="needs-you">
            <SectionTitle icon={<Icon.Alert size={18} />} count={flags.length}>
              Needs you now
            </SectionTitle>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {flags.map((f) => (
              <FlagCard key={f.id} f={f} now={now} />
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="patients" className="space-y-3">
        <div id="patients">
          <SectionTitle icon={<Icon.Users size={18} />} count={active.length}>
            Patients at home
          </SectionTitle>
        </div>
        {flags.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-green-flag">
            <Icon.CheckCircle size={16} /> All clear: no one needs a call right now.
          </p>
        ) : null}
        {active.length === 0 ? (
          <EmptyState icon={<Icon.Plus />} title="No patients at home" hint="Add a discharge from New discharge." />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">{active.map(row)}</Card>
        )}
      </section>

      {upcoming.length ? (
        <section aria-labelledby="appts" className="space-y-3">
          <div id="appts">
            <SectionTitle icon={<Icon.Calendar size={18} />} count={upcoming.length}>
              Booked visits
            </SectionTitle>
          </div>
          <Card className="divide-y divide-line overflow-hidden">
            {upcoming.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <span className="w-44 shrink-0 text-sm font-semibold tabular-nums">{slotLabel(a.starts_at, "en-IN")}</span>
                <Link href={`/patients/${a.patient_id}`} className="min-w-0 flex-1 truncate font-semibold hover:text-brand">
                  {names.get(a.patient_id) ?? "Patient"}
                </Link>
                <span className="text-xs text-muted">{a.doctor ?? "OPD"} · by {a.source === "whatsapp" ? "WhatsApp" : "staff"}</span>
                <Chip tone={a.status === "confirmed" ? "green" : "brand"}>{a.status === "confirmed" ? "Confirmed" : "Booked"}</Chip>
                <AppointmentActions id={a.id} status={a.status as "booked" | "confirmed"} />
              </div>
            ))}
          </Card>
        </section>
      ) : null}

      <Walkthrough />

      {/* Demo mode only (Docker, no keys): play a family's WhatsApp reply through the real rules. */}
      {staff.mode === "demo" ? (
        <DemoTools
          patients={patients.filter((p) => p.status !== "draft").map((p) => ({ id: p.id, name: p.display_name }))}
          scenarios={DEMO_SCENARIOS.map((s) => ({ id: s.id, label: s.label }))}
        />
      ) : null}

      {drafts.length > 0 ? (
        <section aria-labelledby="drafts" className="space-y-3">
          <div id="drafts">
            <SectionTitle icon={<Icon.File size={18} />} count={drafts.length}>
              Drafts to review
            </SectionTitle>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {drafts.map((p) => (
              <Link
                key={p.id}
                href={`/confirm/${p.id}`}
                className="group rounded-2xl border border-amber-flag/30 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <Initials name={p.display_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.display_name}</p>
                    <p className="text-xs text-muted">
                      {LANGUAGE[p.language].label} · discharged {p.discharge_date}
                    </p>
                  </div>
                  <Icon.ChevronRight className="text-muted transition group-hover:translate-x-0.5" />
                </div>
                <div className="mt-3">
                  <Chip tone="amber">Nothing sent yet · review</Chip>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {closed.length ? (
        <details className="group">
          <summary className="cursor-pointer text-sm font-semibold text-muted">Past patients ({closed.length})</summary>
          <Card className="mt-3 divide-y divide-line overflow-hidden">{closed.map(row)}</Card>
        </details>
      ) : null}

      <section aria-label="Today at a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Call now" value={red.length} tone="red" icon={<Icon.Phone />} />
        <StatTile label="Check soon" value={amber.length} tone="amber" icon={<Icon.Clock />} />
        <StatTile label="To review" value={drafts.length} tone="brand" icon={<Icon.File />} />
        <StatTile label="At home" value={atHome.length} tone="green" icon={<Icon.Users />} />
      </section>
    </main>
  );
}

const HEALTH: Record<Level, { label: string; dot: string; text: string }> = {
  green: { label: "Doing well", dot: "bg-green-flag", text: "text-green-flag" },
  amber: { label: "Watch", dot: "bg-amber-flag", text: "text-amber-flag" },
  red: { label: "Call now", dot: "bg-red-flag", text: "text-red-flag" },
};

function PatientRowView({ p, condition, health, day, days, due }: { p: PatientRow; condition: string; health: Level | null; day: number; days: number[]; due: CheckinDay | null }) {
  const status = STATUS[p.status];
  const h = health ? HEALTH[health] : null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition hover:bg-paper/70 sm:flex-nowrap">
      <Link href={`/patients/${p.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap">
        <Initials name={p.display_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{p.display_name}</p>
          <p className="truncate text-sm text-muted">
            {condition} <span className="font-mono text-xs tabular-nums">· {maskPhone(p.phone_e164)}</span>
          </p>
        </div>
        <span
          title={LANGUAGE[p.language].label}
          className="hidden size-8 shrink-0 place-items-center rounded-lg bg-paper text-sm font-semibold sm:grid"
          lang={p.language}
        >
          {LANGUAGE[p.language].short}
        </span>
        <div className="flex w-32 shrink-0 flex-col items-start gap-1 sm:items-end">
          <span className="text-sm font-semibold tabular-nums">Day {day}</span>
          <CheckinDots day={day} days={days} />
        </div>
        <span className="flex w-28 shrink-0 items-center justify-start gap-1.5 text-sm font-semibold sm:justify-end">
          {h ? (
            <>
              <span className={`size-2.5 rounded-full ${h.dot}`} aria-hidden />
              <span className={h.text}>{h.label}</span>
            </>
          ) : (
            <Chip tone={status.tone}>{p.status === "onboarded" ? "No reply yet" : status.label}</Chip>
          )}
        </span>
      </Link>
      <span className="flex w-36 shrink-0 justify-start sm:justify-end">{due ? <CheckinButton patientId={p.id} day={due} /> : null}</span>
    </div>
  );
}

function FlagCard({ f, now }: { f: FlagView; now: number }) {
  const red = f.level === "red";
  const mins = minutesWaiting(f.created_at, now);
  const waited = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
  return (
    <article className={`rounded-2xl border-l-4 bg-white p-4 shadow-xs ring-1 ring-line ${red ? "border-l-red-flag" : "border-l-amber-flag"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={red ? "red" : "amber"}>{red ? "Red · call now" : f.rule_ids.includes("QUESTION") ? "Question for you" : "Amber · check"}</Chip>
        {f.escalated_at ? <Chip tone="red">Escalated</Chip> : null}
        {f.acknowledged_at ? <Chip tone="amber">Answered alert call</Chip> : f.call_stage === 2 ? <Chip tone="red">Doctor rung</Chip> : f.call_stage === 1 ? <Chip tone="red">Nurse rung</Chip> : null}
        <span className="ml-auto text-xs text-muted tabular-nums">waiting {waited}</span>
      </div>
      <Link href={`/patients/${f.patient_id}`} className="mt-2 block text-lg font-bold hover:text-brand">
        {f.patientName}
      </Link>
      {f.evidence?.reasons?.length ? (
        <ul className="mt-1 space-y-0.5 text-sm">
          {f.evidence.reasons.map((r, i) => (
            <li key={i} className="flex gap-2">
              <span className={`mt-2 size-1.5 shrink-0 rounded-full ${red ? "bg-red-flag" : "bg-amber-flag"}`} aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      ) : null}
      {f.evidence?.transcriptExcerpt ? (
        <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-sm text-muted italic">“{f.evidence.transcriptExcerpt}”</p>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">{f.rule_ids.join(" · ")}</span>
        <span className="flex flex-wrap items-center gap-2">
          <ReplyBox flagId={f.id} />
          <CalledButton flagId={f.id} />
        </span>
      </div>
    </article>
  );
}
