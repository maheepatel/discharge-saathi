import { Icon } from "@/app/components/icons";
import { Card, Chip, type Tone } from "@/app/components/ui";
import { careQuestions, careQuestionsEn, careTypeOf } from "@/lib/agent/care";
import type { PlanFields } from "@/lib/ai/schemas";
import { SCHEDULE_REASON } from "@/lib/checkins/plan-schedule";
import { LANGUAGE_INFO, type Language } from "@/lib/config/constants";
import type { HistoryCheckin } from "@/lib/db/history";
import type { PatientStatus } from "@/lib/db/types";
import { doseSlots } from "@/lib/text/patient-dose";
import { CheckinButton } from "../../dashboard/checkin-button";

// The whole follow-up, day by day: what the agent sends and asks, and what came back.
// Staff see it in the family's language and in English; the demo can send any day now.

const REMINDER_TIMES = [
  { slot: "Morning", time: "8:00 am" },
  { slot: "Afternoon", time: "1:00 pm" },
  { slot: "Night", time: "8:00 pm" },
] as const;
const LEVEL: Record<string, { tone: Tone; word: string }> = {
  green: { tone: "green", word: "Green: doing well" },
  amber: { tone: "amber", word: "Amber: nurse to review" },
  red: { tone: "red", word: "Red: call now" },
};

function dateOf(dischargeIso: string, day: number): string {
  const d = new Date(Date.parse(`${dischargeIso}T00:00:00+05:30`) + day * 86_400_000);
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d);
}

export function FollowUpPlan(props: {
  patientId: string;
  procedure: string;
  status: PatientStatus;
  language: Language;
  dischargeIso: string;
  today: number;
  schedule: readonly number[];
  fields: PlanFields | null;
  checkins: readonly HistoryCheckin[];
}) {
  const { patientId, status, language, dischargeIso, today, schedule, fields, checkins } = props;
  const care = careTypeOf(props.procedure, fields);
  const family = careQuestions(care, language);
  const english = careQuestionsEn(care).slice(0, 4);
  const byDay = new Map(checkins.map((c) => [c.day, c]));
  const canSend = status !== "draft" && status !== "closed";
  const meds = (fields?.medicines ?? []).filter((m) => m.name);
  const perSlot = REMINDER_TIMES.map((t, i) => ({
    ...t,
    meds: meds.filter((m) => doseSlots(m.frequency)?.[i]).map((m) => m.name),
  }));
  const sos = meds.filter((m) => !doseSlots(m.frequency)).map((m) => m.name);
  const lastCourse = Math.max(0, ...meds.map((m) => m.days ?? 0));

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <p className="flex items-center gap-2 font-bold">
          <Icon.Calendar size={18} /> Check-in days for {care.replace("-", " ")}: {schedule.map((d) => `day ${d}`).join(", ")}
        </p>
        <p className="mt-1 text-sm text-muted">
          {SCHEDULE_REASON[care] ?? "Short illness: asked the day after the medicines end, and 3 days later."} Tablet reminders are daily, separate from check-ins.
        </p>
      </Card>

      <section aria-label="Daily tablet reminders" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon.Pill size={18} /> Daily tablet reminders{lastCourse ? ` (until day ${lastCourse})` : ""}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {perSlot.map((s) => (
            <Card key={s.slot} className="p-4">
              <p className="text-sm font-semibold text-muted">
                {s.slot} · {s.time}
              </p>
              {s.meds.length ? (
                <ul className="mt-1 text-sm">
                  {s.meds.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted">No tablets</p>
              )}
              {s.meds.length ? <p className="mt-2 text-xs text-muted">One WhatsApp message with Taken / Not taken buttons. SMS if WhatsApp doesn&apos;t deliver in 2 hours.</p> : null}
            </Card>
          ))}
        </div>
        {sos.length ? <p className="text-sm text-muted">Only when needed (no reminder): {sos.join(", ")}</p> : null}
      </section>

      <section aria-label="Check-in timeline" className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Icon.Phone size={18} /> What the agent sends, day by day
        </h2>
        <ol className="relative space-y-3 border-l-2 border-line pl-5">
          <li className="relative">
            <span className="absolute top-4 -left-[27px] size-3 rounded-full bg-brand" aria-hidden />
            <Card className="p-4">
              <p className="font-semibold">Day 0 · {dateOf(dischargeIso, 0)} · Discharge</p>
              <p className="mt-1 text-sm text-muted">
                Voice note of the approved plan in {LANGUAGE_INFO[language].label}, medicine table, warning signs, and the QR on the printed summary. Family can send SUMMARY any time to hear it again.
              </p>
            </Card>
          </li>
          {schedule.map((d) => {
            const c = byDay.get(d);
            const state = c?.level ? "answered" : c ? "sent" : d === today ? "today" : d < today ? "missed" : "upcoming";
            const lv = c?.level ? LEVEL[c.level] : null;
            return (
              <li key={d} className="relative">
                <span
                  className={`absolute top-4 -left-[27px] size-3 rounded-full ${state === "answered" ? "bg-green-flag" : state === "today" ? "bg-amber-flag" : state === "missed" ? "bg-red-flag" : "bg-line"}`}
                  aria-hidden
                />
                <Card className={`p-4 ${state === "today" ? "ring-2 ring-amber-flag/40" : ""}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">
                      Day {d} · {dateOf(dischargeIso, d)}
                    </p>
                    {lv ? <Chip tone={lv.tone}>{lv.word}</Chip> : null}
                    {state === "sent" ? <Chip tone="brand">Sent, waiting for reply</Chip> : null}
                    {state === "today" ? <Chip tone="amber">Due today</Chip> : null}
                    {state === "missed" ? <Chip tone="red">Not sent</Chip> : null}
                    <span className="ml-auto">{canSend && !c ? <CheckinButton patientId={patientId} day={d} /> : null}</span>
                  </div>
                  <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold tracking-wide text-muted uppercase">Asked in {LANGUAGE_INFO[language].label}</p>
                      <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                        {family.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ol>
                    </div>
                    {language !== "en-IN" ? (
                      <div>
                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">In English</p>
                        <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
                          {english.map((q) => (
                            <li key={q}>{q}</li>
                          ))}
                        </ol>
                      </div>
                    ) : null}
                  </div>
                  <p className="mt-2 text-xs text-muted">
                    Family answers in one voice note. Code reads it and replies with what it heard and a green, amber or red result. Red alerts the ward at once; if nobody calls in 10 minutes, the on-call nurse gets a phone call.
                  </p>
                </Card>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
