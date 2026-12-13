import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { Banner, ButtonLink, Card, Chip, PageHeader, STEPS, Stepper, cx } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { LANGUAGE_INFO } from "@/lib/config/constants";
import { getLatestPlan } from "@/lib/db/plans";
import { CARE_LABEL, careQuestionsEn, careTypeOf, RULEBOOKS } from "@/lib/agent/care";
import { getHospital } from "@/lib/db/hospital";
import { doseCode } from "@/lib/text/dose-code";
import { doseSlots } from "@/lib/text/patient-dose";
import { planSafetyWarnings } from "@/lib/text/formulary";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { maskPhone } from "@/lib/text/normalize";
import { PlanEditor } from "./plan-editor";
import { ReadBack } from "./read-back";
import { readBackLines } from "@/lib/text/read-back";
import { ApproveAndPrintButton, PrintReportButton, ReportPrintProvider, ReportQr } from "./report-print";

export const metadata = { title: "Discharge summary" };

const fmtDate = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(
        new Date(`${iso}T00:00:00Z`),
      )
    : "—";

// The draft shown the way hospitals print a discharge summary: patient block,
// a ℞ table with 1-0-1 dosing, then care sections, beside the original text.
// Staff can edit the draft (PlanEditor) until they approve it.
export default async function ConfirmPage({ params }: { params: Promise<{ patientId: string }> }) {
  const staff = await requireStaffPage();
  const { patientId } = await params;
  const draft = await getLatestPlan(staff, patientId);
  if (!draft) notFound();
  const { patient, fields, rawText } = draft;
  const unsure = new Set(fields.uncertain);
  const checkAll = unsure.has("all");
  // Dose-guard: code checks each dose against usual adult ranges (10x slips, mg/g mix-ups).
  const doseIssues = draft.approved ? [] : planSafetyWarnings(fields, rawText);
  const noReminder = fields.medicines.filter((m) => !doseSlots(m.frequency) && doseCode(m.frequency).code !== "SOS").map((m) => m.name);
  const doseRows = new Set(doseIssues.map((w) => `medicines.${w.index}`));
  const flagged = (key: string) => checkAll || doseRows.has(key) || [...unsure].some((u) => u === key || u.startsWith(`${key}.`));
  const hospital = (await getHospital(staff)).name;
  // Which follow-up this patient gets: chosen by code from the plan's own words.
  const care = careTypeOf(patient.procedure, fields, rawText);
  const book = RULEBOOKS[care];
  const schedule = scheduleFor(patient.procedure, fields, rawText);

  return (
    <ReportPrintProvider patientId={patient.id}>
    <main className="space-y-6">
      <Link href="/dashboard" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline print:hidden">
        ← Back to dashboard
      </Link>
      <div className="print:hidden">
        <Stepper steps={STEPS} current={draft.approved ? 3 : 2} />
      </div>
      <div className="print:hidden">
      <PageHeader
        eyebrow={draft.approved ? "Approved plan" : "Review draft"}
        title={patient.display_name}
        meta={draft.approved ? <Chip tone="green">Approved</Chip> : <Chip tone="amber">Not sent to family</Chip>}
        action={
          draft.approved ? <PrintReportButton /> : draft.hasPlan ? <ApproveAndPrintButton doseWarnings={doseIssues.length} /> : undefined
        }
      />
      </div>
      {draft.hasPlan && !draft.approved ? <ReadBack lines={readBackLines(patient.display_name, fields)} doseWarnings={doseIssues.length} /> : null}

      {!draft.hasPlan ? (
        <Card className="flex flex-col items-start gap-3 p-6">
          <p className="font-semibold">No plan yet</p>
          <p className="text-sm text-muted">This patient was added from a list. Dictate or upload the discharge summary to create the plan.</p>
          <ButtonLink href="/intake">
            <Icon.Plus size={18} /> Add the plan
          </ButtonLink>
        </Card>
      ) : (
        <>
          {fields.medicines.length === 0 ? (
            <Banner tone="red" title="Nothing could be read automatically">
              {fields.notes ?? "Fill the plan from the original before approving."}
            </Banner>
          ) : null}
          {doseIssues.length ? (
            <div className="print:hidden">
              <Banner tone="red" title={`Dose check: ${doseIssues.length} line${doseIssues.length === 1 ? "" : "s"} to confirm with the doctor`}>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {doseIssues.map((w, i) => (
                    <li key={i}>
                      <b>{w.name}</b>: {w.message}
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-xs">Checked by code against usual adult doses. Fix it in the editor below, or confirm when you approve.</p>
              </Banner>
            </div>
          ) : null}
          {noReminder.length && !draft.approved ? (
            <div className="print:hidden">
              <Banner tone="amber" title={`No daily WhatsApp reminder for ${noReminder.length} medicine${noReminder.length === 1 ? "" : "s"}`}>
                {noReminder.join(", ")}: the timing is not morning / afternoon / night (for example weekly, every 6 hours, or not written). The family sees the
                doctor&apos;s words in the medicine list. Explain these at discharge, or change the timing in the editor.
              </Banner>
            </div>
          ) : null}
          {fields.medicines.length === 0 ? null : checkAll ? (
            <Banner tone="amber" title="Check every field against the original">
              Marked rows need a closer look.
            </Banner>
          ) : null}

          {/* Only a draft can change; the key remounts the form with the saved values. */}
          {!draft.approved ? (
            <div id="plan-editor" className="scroll-mt-20 print:hidden">
              <PlanEditor key={JSON.stringify(fields)} patientId={patient.id} fields={fields} />
            </div>
          ) : null}

          <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr] print:block">
            <Card className="overflow-hidden print:rounded-none print:border-0 print:shadow-none">
              <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-ink/80 px-5 py-4 sm:px-6">
                <div>
                  <p className="text-xs font-semibold tracking-widest text-muted uppercase">{hospital}</p>
                  <h2 className="mt-0.5 text-xl font-bold tracking-tight">Discharge Summary</h2>
                </div>
                <p className="text-sm text-muted">
                  Date of discharge <span className="font-semibold text-ink tabular-nums">{fmtDate(patient.discharge_date)}</span>
                </p>
              </div>

              <dl className="grid grid-cols-2 border-b border-line text-sm sm:grid-cols-3">
                <Cell label="Patient" value={patient.display_name} />
                <Cell label="Procedure" value={fields.procedure === "c-section" ? "LSCS (C-section)" : "Other"} flagged={flagged("procedure")} />
                <Cell label="Language" value={LANGUAGE_INFO[patient.language].label} />
                <Cell label="WhatsApp" value={maskPhone(patient.phone_e164)} mono />
                <Cell label="Follow-up" value={fields.followUpDate ? fmtDate(fields.followUpDate) : "—"} flagged={flagged("followUpDate")} />
                <Cell label="Review at" value={fields.followUpWith ?? "—"} />
              </dl>

              <section className="px-5 py-5 sm:px-6" aria-labelledby="rx">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id="rx" className="flex items-baseline gap-2 font-bold">
                    <span className="font-serif text-2xl leading-none text-brand">℞</span> Medicines
                    <span className="text-sm font-normal text-muted tabular-nums">({fields.medicines.length})</span>
                  </h3>
                  <p className="text-xs text-muted">
                    <span className="font-mono font-semibold text-ink">1-0-1</span> = Morning · Afternoon · Night
                  </p>
                </div>

                {fields.medicines.length ? (
                  <>
                    <table className="hidden w-full border-collapse text-sm sm:table">
                      <thead>
                        <tr className="border-y border-line bg-paper text-left text-xs tracking-wide text-muted uppercase">
                          <th className="w-8 px-2 py-2 font-semibold">#</th>
                          <th className="px-2 py-2 font-semibold">Medicine</th>
                          <th className="px-2 py-2 font-semibold">Dose</th>
                          <th className="px-2 py-2 text-center font-semibold">Frequency</th>
                          <th className="px-2 py-2 font-semibold">Food</th>
                          <th className="px-2 py-2 text-right font-semibold">Duration</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fields.medicines.map((m, i) => {
                          const d = doseCode(m.frequency);
                          const rowFlag = flagged(`medicines.${i}`);
                          return (
                            <tr key={i} className={cx("border-b border-line align-top", rowFlag && "bg-amber-50/60")}>
                              <td className="px-2 py-2.5 text-muted tabular-nums">{i + 1}</td>
                              <td className="px-2 py-2.5 font-semibold">{m.name}</td>
                              <td className="px-2 py-2.5 tabular-nums">{m.dose ?? <Missing />}</td>
                              <td className="px-2 py-2.5 text-center">
                                {d.code ? (
                                  <span className="inline-block rounded-md bg-teal-50 px-2 py-0.5 font-mono text-base font-bold tracking-wider text-brand">
                                    {d.code}
                                  </span>
                                ) : (
                                  <Missing />
                                )}
                                {m.frequency ? <p className="mt-0.5 text-xs text-muted">{m.frequency}</p> : null}
                              </td>
                              <td className="px-2 py-2.5 text-xs text-muted">{d.food ?? "—"}</td>
                              <td className="px-2 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
                                {m.days ? `${m.days} days` : <Missing />}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    <ol className="divide-y divide-line border-y border-line sm:hidden">
                      {fields.medicines.map((m, i) => {
                        const d = doseCode(m.frequency);
                        return (
                          <li key={i} className={cx("flex items-center gap-3 py-3", flagged(`medicines.${i}`) && "bg-amber-50/60")}>
                            <span className="w-5 text-sm text-muted tabular-nums">{i + 1}</span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">{m.name}</p>
                              <p className="text-xs text-muted">
                                {[m.dose, m.days ? `${m.days} days` : null, d.food].filter(Boolean).join(" · ") || "—"}
                              </p>
                            </div>
                            <span className="rounded-md bg-teal-50 px-2 py-1 font-mono text-sm font-bold text-brand">{d.code ?? "?"}</span>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                ) : (
                  <Missing />
                )}
              </section>

              <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2">
                <Section title="Long-term conditions" icon={<Icon.Activity size={18} />} items={fields.conditions ?? []} flagged={flagged("conditions")} />
                <Section title="Allergies" icon={<Icon.Alert size={18} />} items={fields.allergies?.length ? fields.allergies : ["Not recorded (ask the patient)"]} flagged={flagged("allergies")} tone="red" />
                <Section title="Wound care" icon={<Icon.Bandage size={18} />} items={fields.woundCare} flagged={flagged("woundCare")} />
                <Section title="Return to hospital if" icon={<Icon.Alert size={18} />} items={fields.warningSigns} flagged={flagged("warningSigns")} tone="red" />
                <Section title="Food and diet" icon={<Icon.Note size={18} />} items={fields.diet?.length ? fields.diet : ["Not recorded (ask about food preference)"]} flagged={flagged("diet")} />
                <Section title="Activity and rest" icon={<Icon.Activity size={18} />} items={fields.activity} flagged={flagged("activity")} />
                <Section title="Emergency" icon={<Icon.Phone size={18} />} items={["Call 108 for heavy bleeding, fainting or trouble breathing"]} tone="red" />
              </div>

              <div className="border-t border-line bg-teal-50/60 px-5 py-4 text-sm sm:px-6">
                <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
                  Follow-up plan <Chip tone="brand">{CARE_LABEL[care]}</Chip>
                  {book.signedBy.startsWith("DRAFT") ? <Chip tone="amber">Draft rules · needs clinician sign-off</Chip> : null}
                </p>
                <p className="mt-2">
                  Daily medicine reminders while each course runs. WhatsApp voice check-ins on days {schedule.slice(0, -1).join(", ")}{schedule.length > 1 ? " and " : ""}{schedule.at(-1)} ask: <b>{careQuestionsEn(care).join(" · ")}</b>
                </p>
                <p className="mt-1 text-muted">Plus daily medicine reminders and a reminder the day before the doctor visit. Families can send SUMMARY or LANGUAGE anytime.</p>
              </div>

              {fields.notes ? (
                <div className="border-t border-line px-5 py-4 text-sm sm:px-6">
                  <p className="text-xs font-semibold tracking-wide text-muted uppercase">Notes</p>
                  <p className="mt-1">{fields.notes}</p>
                </div>
              ) : null}

              {draft.approved ? <ReportQr /> : null}
            </Card>

            <Card className="h-fit p-5 xl:sticky xl:top-24 print:hidden">
              <details open className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-muted">
                  <Icon.File size={18} /> Original text
                  <Icon.ChevronRight size={16} className="ml-auto transition group-open:rotate-90" />
                </summary>
                <p className="mt-3 max-h-[70vh] overflow-auto text-sm leading-relaxed whitespace-pre-wrap">
                  {rawText ?? "The original was a scan or PDF. Compare with the paper copy."}
                </p>
              </details>
            </Card>
          </div>
        </>
      )}

    </main>
    </ReportPrintProvider>
  );
}

function Cell({ label, value, flagged, mono }: { label: string; value: string; flagged?: boolean; mono?: boolean }) {
  return (
    <div className={cx("border-r border-b border-line px-4 py-2.5", flagged && "bg-amber-50/60")}>
      <dt className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className={cx("mt-0.5 truncate font-semibold", mono && "font-mono text-xs tabular-nums")}>{value}</dd>
    </div>
  );
}

function Section({ title, icon, items, flagged, tone }: { title: string; icon: ReactNode; items: string[]; flagged?: boolean; tone?: "red" }) {
  return (
    <section className={cx("bg-white px-5 py-4 sm:px-6", flagged && "bg-amber-50/60")}>
      <h3 className={cx("flex items-center gap-2 text-sm font-bold", tone === "red" && "text-red-flag")}>
        {icon} {title}
        {flagged ? (
          <span className="ml-auto">
            <Chip tone="amber">Check</Chip>
          </span>
        ) : null}
      </h3>
      {items.length ? (
        <ul className="mt-2 space-y-1 text-sm">
          {items.map((x, i) => (
            <li key={i} className="flex gap-2">
              <span className={cx("mt-2 size-1.5 shrink-0 rounded-full", tone === "red" ? "bg-red-flag" : "bg-muted/60")} aria-hidden />
              {x}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">
          <Missing />
        </p>
      )}
    </section>
  );
}

function Missing() {
  return <span className="text-sm text-muted italic">Not in the original</span>;
}
