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
import { minutesWaiting } from "@/lib/flags/core";
import { listOpenFlagViews } from "@/lib/flags/flags";
import type { FlagView } from "@/lib/db/types";
import { AutoRefresh, CalledButton, DemoTools } from "./live";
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

function dayAfterDischarge(date: string, now: number): number {
  const d = Date.parse(`${date}T00:00:00+05:30`);
  return Math.max(0, Math.floor((now - d) / 86_400_000));
}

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
  const [sent, planFields] = await Promise.all([
    sentCheckinDays(staff, patients.map((p) => p.id)),
    approvedFieldsByPatient(staff, patients.map((p) => p.id)),
  ]);
  // Each patient's own check-in days, from their approved plan.
  const scheduleOf = (p: PatientRow) => scheduleFor(p.procedure, planFields.get(p.id) ?? null);
  const red = flags.filter((f) => f.level === "red");
  const amber = flags.filter((f) => f.level === "amber");
  const drafts = patients.filter((p) => p.status === "draft");
  const atHome = patients.filter((p) => p.status !== "draft" && p.status !== "closed");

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

      <section aria-label="Today at a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Call now" value={red.length} tone="red" icon={<Icon.Phone />} />
        <StatTile label="Check soon" value={amber.length} tone="amber" icon={<Icon.Clock />} />
        <StatTile label="To review" value={drafts.length} tone="brand" icon={<Icon.File />} />
        <StatTile label="At home" value={atHome.length} tone="green" icon={<Icon.Users />} />
      </section>

      <section aria-labelledby="needs-you" className="space-y-3">
        <div id="needs-you">
          <SectionTitle icon={<Icon.Alert size={18} />} count={flags.length}>
            Needs you now
          </SectionTitle>
        </div>
        {flags.length === 0 ? (
          <EmptyState
            icon={<Icon.CheckCircle />}
            title="All clear"
            hint="No one needs a call. Red and amber check-ins appear here, red first."
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {flags.map((f) => (
              <FlagCard key={f.id} f={f} now={now} />
            ))}
          </div>
        )}
      </section>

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

      <section aria-labelledby="patients" className="space-y-3">
        <div id="patients">
          <SectionTitle icon={<Icon.Users size={18} />} count={patients.length}>
            Patients
          </SectionTitle>
        </div>
        {patients.length === 0 ? (
          <EmptyState icon={<Icon.Plus />} title="No patients yet" hint="Add a discharge from New discharge." />
        ) : (
          <Card className="divide-y divide-line overflow-hidden">
            {patients.map((p) => (
              <PatientRowView
                key={p.id}
                p={p}
                day={dayAfterDischarge(p.discharge_date, now)}
                days={scheduleOf(p)}
                due={p.status === "approved" || p.status === "onboarded" ? dueCheckinDay(p.discharge_date, now, sent.get(p.id) ?? [], scheduleOf(p)) : null}
              />
            ))}
          </Card>
        )}
      </section>
    </main>
  );
}

function PatientRowView({ p, day, days, due }: { p: PatientRow; day: number; days: number[]; due: CheckinDay | null }) {
  const status = STATUS[p.status];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition hover:bg-paper/70 sm:flex-nowrap">
    <Link href={`/confirm/${p.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap">
      <Initials name={p.display_name} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{p.display_name}</p>
        <p className="font-mono text-xs text-muted tabular-nums">{maskPhone(p.phone_e164)}</p>
      </div>
      <span
        title={LANGUAGE[p.language].label}
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-paper text-sm font-semibold"
        lang={p.language}
      >
        {LANGUAGE[p.language].short}
      </span>
      <span className="hidden w-24 shrink-0 text-sm text-muted md:block">{p.procedure === "c-section" ? "C-section" : p.procedure}</span>
      <div className="flex w-32 shrink-0 flex-col items-start gap-1 sm:items-end">
        <span className="text-xs text-muted tabular-nums">Day {day}</span>
        <CheckinDots day={day} days={days} />
      </div>
      <span className="flex w-32 shrink-0 justify-start sm:justify-end">
        <Chip tone={status.tone}>{status.label}</Chip>
      </span>
    </Link>
      <span className="flex w-36 shrink-0 justify-start sm:justify-end">
        {due ? <CheckinButton patientId={p.id} day={due} /> : null}
      </span>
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
        <Chip tone={red ? "red" : "amber"}>{red ? "Red · call now" : "Amber · check"}</Chip>
        {f.escalated_at ? <Chip tone="red">Escalated</Chip> : null}
        <span className="ml-auto text-xs text-muted tabular-nums">waiting {waited}</span>
      </div>
      <Link href={`/confirm/${f.patient_id}`} className="mt-2 block text-lg font-bold hover:text-brand">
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
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">{f.rule_ids.join(" · ")}</span>
        <CalledButton flagId={f.id} />
      </div>
    </article>
  );
}
