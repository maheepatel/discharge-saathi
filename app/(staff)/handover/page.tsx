import Link from "next/link";
import { Icon } from "@/app/components/icons";
import { Card, Chip, EmptyState, PageHeader } from "@/app/components/ui";
import { slotLabel } from "@/lib/appointments/slots";
import { listAppointments } from "@/lib/appointments/store";
import { requireStaffPage } from "@/lib/auth/guard";
import { handoverInputs } from "@/lib/db/handover";
import { latestLevels } from "@/lib/db/history";
import { approvedFieldsByPatient, listPatients } from "@/lib/db/queries";
import { listOpenFlagViews } from "@/lib/flags/flags";
import { conditionLabel, dayAfterDischarge } from "@/lib/text/condition";
import { friendlyDate } from "@/lib/text/medicine-chart";
import type { Level } from "@/lib/triage/types";
import { PrintButton } from "./print-button";

// Ward handover sheet (I-PASS order): one page for the next shift, built by
// code from what is already recorded: home check-ins, open alerts, dose
// replies, booked visits and the nurses' voice notes from the last 24 hours.
// Nothing is generated or guessed; empty parts say so.

export const metadata = { title: "Handover" };

function requestTime(): number {
  return Date.now();
}

const SEVERITY: Record<Level | "none", { label: string; tone: "red" | "amber" | "green" | "neutral"; rank: number }> = {
  red: { label: "Red: call now", tone: "red", rank: 0 },
  amber: { label: "Watch", tone: "amber", rank: 1 },
  none: { label: "No reply yet", tone: "neutral", rank: 2 },
  green: { label: "Stable", tone: "green", rank: 3 },
};

export default async function HandoverPage() {
  const staff = await requireStaffPage();
  const now = requestTime();
  const since = new Date(now - 24 * 3600_000).toISOString();
  const patients = (await listPatients(staff)).filter((p) => p.status !== "draft" && p.status !== "closed");
  const ids = patients.map((p) => p.id);
  const [fields, levels, flags, appointments, inputs] = await Promise.all([
    approvedFieldsByPatient(staff, ids),
    latestLevels(staff, ids),
    listOpenFlagViews(staff),
    listAppointments(staff.hospitalId, { fromIso: new Date(now).toISOString(), limit: 100 }),
    handoverInputs(staff, ids, since),
  ]);
  const rows = patients
    .map((p) => {
      const open = flags.filter((f) => f.patient_id === p.id);
      const level: Level | "none" = open.some((f) => f.level === "red") ? "red" : open.length ? "amber" : (levels.get(p.id) ?? "none");
      const plan = fields.get(p.id) ?? null;
      const doses = inputs.doses.get(p.id) ?? [];
      const notes = inputs.notes.get(p.id) ?? [];
      const visit = appointments.find((a) => a.patient_id === p.id && (a.status === "booked" || a.status === "confirmed"));
      const actions = [
        ...open.map((f) => `${f.level === "red" ? "Call the family now" : "Call to check"}: ${(f.evidence?.reasons ?? []).join("; ") || f.rule_ids.join(", ")}`),
        ...(doses.filter((d) => d.response === "missed").length ? [`Not taken: ${doses.filter((d) => d.response === "missed").map((d) => `${d.slot} (${d.medicines.join(", ")})`).join("; ")}`] : []),
        ...(doses.filter((d) => !d.response).length >= 2 ? [`${doses.filter((d) => !d.response).length} dose reminders unanswered: check the family is reachable`] : []),
        ...notes.flatMap((n) => n.report.handover),
        ...(visit ? [`Visit ${slotLabel(visit.starts_at, "en-IN")} (${visit.doctor ?? "OPD"})`] : []),
      ];
      return { p, level, plan, notes, actions, day: dayAfterDischarge(p.discharge_date, now) };
    })
    .sort((a, b) => SEVERITY[a.level].rank - SEVERITY[b.level].rank || a.p.display_name.localeCompare(b.p.display_name));

  const stamp = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(now);

  return (
    <main className="space-y-5">
      <PageHeader
        eyebrow={stamp}
        title="Shift handover"
        meta={<span>Patients at home, sickest first. Built from check-ins, alerts, dose replies, visits and nurse voice notes of the last 24 h.</span>}
        action={<PrintButton />}
      />
      {rows.length === 0 ? (
        <EmptyState icon={<Icon.Users />} title="No patients at home" hint="Approved patients appear here." />
      ) : (
        <div className="space-y-3">
          {rows.map(({ p, level, plan, notes, actions, day }) => (
            <Card key={p.id} className="break-inside-avoid p-4 print:shadow-none">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={SEVERITY[level].tone}>{SEVERITY[level].label}</Chip>
                <Link href={`/patients/${p.id}`} className="text-lg font-bold hover:text-brand">
                  {p.display_name}
                </Link>
                <span className="text-sm text-muted">
                  {conditionLabel(p.procedure, plan)} · Day {day} at home
                </span>
              </div>
              <div className="mt-3 grid gap-3 text-sm md:grid-cols-3">
                <section>
                  <h3 className="text-xs font-bold tracking-wide text-muted uppercase">Patient summary</h3>
                  <p className="mt-1">
                    <b>Conditions:</b> {plan?.conditions?.length ? plan.conditions.join(", ") : "none recorded"}
                  </p>
                  <p className={plan?.allergies?.length ? "font-semibold text-red-flag" : "text-muted"}>
                    <b>Allergies:</b> {plan?.allergies?.length ? plan.allergies.join(", ") : "not recorded"}
                  </p>
                  {plan?.followUpDate ? (
                    <p>
                      <b>Follow-up:</b> {friendlyDate(plan.followUpDate, "en-IN", true)}
                      {Date.parse(`${plan.followUpDate}T23:59:59+05:30`) < now ? <span className="text-amber-flag"> (date passed: check it happened)</span> : null}
                    </p>
                  ) : null}
                </section>
                <section>
                  <h3 className="text-xs font-bold tracking-wide text-muted uppercase">Action list</h3>
                  {actions.length ? (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {actions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-muted">Nothing pending</p>
                  )}
                </section>
                <section>
                  <h3 className="text-xs font-bold tracking-wide text-muted uppercase">Nurse notes (24 h)</h3>
                  {notes.length ? (
                    <ul className="mt-1 space-y-1">
                      {notes.map((n) => (
                        <li key={n.id}>
                          {n.report.vitals.length ? <span>{n.report.vitals.map((v) => `${v.name} ${v.value}`).join(", ")}. </span> : null}
                          {n.report.concerns.length ? <span className="text-amber-flag">Concerns: {n.report.concerns.join("; ")}. </span> : null}
                          {!n.report.vitals.length && !n.report.concerns.length ? <span>{n.report.situation ?? n.report.observations.slice(0, 2).join(" ")}</span> : null}
                          <span className="text-xs text-muted"> ({n.author_name ?? "staff"})</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-muted">No notes. Dictate one on the patient page.</p>
                  )}
                </section>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="hidden pt-6 text-sm print:flex print:justify-between">
        <span>Handed over by: ____________________</span>
        <span>Received and read back by: ____________________</span>
      </p>
    </main>
  );
}
