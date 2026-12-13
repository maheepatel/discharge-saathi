import { visitReminder, visitSms } from "@/lib/agent/reminders";
import { appointmentReminder } from "@/lib/appointments/slots";
import { activeAppointment } from "@/lib/appointments/store";
import { handleInbound, sendCheckinPrompt, sendToFamily, systemStaff } from "@/lib/agent/whatsapp-agent";
import { drainInbound } from "@/lib/agent/inbound-queue";
import { escalateAllOverdue } from "@/lib/flags/flags";
import { dueCheckinDay } from "@/lib/checkins/schedule";
import { activePatients, requireCronSecret } from "@/lib/cron/active-patients";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { env } from "@/lib/config/env";
import { insertCheckin } from "@/lib/db/checkins";
import { withRoute } from "@/lib/http/errors";
import { log } from "@/lib/log";

// Daily follow-up job (run once a day, 09:00 IST via vercel.json):
//  1) the check-in due today (the patient's own days, lib/checkins/plan-schedule.ts), if not sent;
//  2) the doctor-visit reminder, the day before and on the day.
// Medicine reminders go at each dose time instead: /api/cron/reminders.
// Auth: header "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends it).

export const GET = withRoute(async (req, _ctx: unknown, { requestId }) => {
  requireCronSecret(req);

  if (env.MESSAGING_PAUSED) return Response.json({ ok: true, paused: true });
  // Family messages still waiting for a retry go first, then any red flag nobody called.
  await drainInbound(handleInbound, { limit: 50 });
  await escalateAllOverdue(requestId).catch(() => log.error("cron_escalation_failed", { requestId }));
  const now = Date.now();
  const todayIst = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const counts = { checkins: 0, visits: 0 };
  // One phone linked to several patients (a relative, or a tester scanning
  // many cards) gets at most one of each kind per day, for its newest patient,
  // the same patient its replies go to.
  const reached = { checkin: new Set<string>(), visit: new Set<string>() };

  for (const { patient, hospitalName, sent, plan } of await activePatients()) {
    try {
      // Days follow the plan: wounds 3/6/9/12/15; short courses the day after the medicines end.
      const day = dueCheckinDay(patient.discharge_date, now, sent, scheduleFor(patient.procedure, plan));
      if (day) {
        const r = await insertCheckin(systemStaff(patient), patient, day);
        if (!("duplicate" in r) && (await sendCheckinPrompt(patient, day, hospitalName, requestId, reached.checkin))) counts.checkins += 1;
      }
      if (!plan) continue;
      // A booked appointment tomorrow beats the plan's follow-up date.
      const booked = await activeAppointment(patient.id);
      const apptNote = booked ? appointmentReminder(booked.starts_at, patient.language, now) : null;
      if (apptNote) {
        if (await sendToFamily(patient, apptNote, requestId, reached.visit)) counts.visits += 1;
        continue;
      }
      const visit = visitReminder(plan, patient.language, todayIst);
      if (visit && (await sendToFamily(patient, visit, requestId, reached.visit, visitSms(plan, patient.language, todayIst)))) counts.visits += 1;
    } catch {
      // One patient's failure never stops everyone else's reminders.
      log.error("cron_patient_failed", { requestId });
    }
  }
  log.info("cron_daily", { requestId, ...counts });
  return Response.json({ ok: true, ...counts });
});
