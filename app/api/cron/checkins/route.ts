import { createHash, timingSafeEqual } from "node:crypto";
import { medicineReminder, medicineSms, visitReminder, visitSms } from "@/lib/agent/reminders";
import { handleInbound, sendCheckinPrompt, sendToFamily, systemStaff } from "@/lib/agent/whatsapp-agent";
import { drainInbound } from "@/lib/agent/inbound-queue";
import { escalateAllOverdue } from "@/lib/flags/flags";
import { PlanFieldsSchema, type PlanFields } from "@/lib/ai/schemas";
import { daysSinceDischarge, dueCheckinDay } from "@/lib/checkins/schedule";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { env } from "@/lib/config/env";
import { insertCheckin } from "@/lib/db/checkins";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { DEMO_HOSPITAL } from "@/lib/demo/fixtures";
import { HttpError, withRoute } from "@/lib/http/errors";
import { log } from "@/lib/log";

// Daily follow-up job (run once a day, 09:00 IST via vercel.json):
//  1) the check-in due today (day 3, 6, 9, 12, 15 after discharge), if not sent;
//  2) today's medicines while any course is running;
//  3) the doctor-visit reminder, the day before and on the day.
// Auth: header "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends it).

const same = (a: string, b: string) => {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

type Active = { patient: PatientRow; hospitalName: string; sent: number[]; plan: PlanFields | null };

const approvedFields = (plans: { fields: unknown; approved_at: string | null; created_at: string }[]) => {
  const latest = plans.filter((p) => p.approved_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const parsed = PlanFieldsSchema.safeParse(latest?.fields);
  return parsed.success ? parsed.data : null;
};

async function activePatients(): Promise<Active[]> {
  if (env.DEMO_MODE) {
    const s = demoStore();
    return [...s.patients]
      .reverse() // newest first, like the database query
      .filter((p) => p.status === "approved" || p.status === "onboarded")
      .map((p) => ({
        patient: p,
        hospitalName: DEMO_HOSPITAL.name,
        sent: s.checkins.filter((c) => c.patient_id === p.id).map((c) => c.day),
        plan: approvedFields(s.plans.filter((x) => x.patient_id === p.id)),
      }));
  }
  const db = createSupabaseAdminClient();
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db
    .from("patients")
    .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status, hospitals(name), checkins(day), plans(fields, approved_at, created_at)")
    .in("status", ["approved", "onboarded"])
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`cron patients query failed: ${error.code}`);
  return (data ?? []).map((row) => {
    const { hospitals, checkins, plans, ...rest } = row as typeof row & {
      hospitals?: { name?: string } | null;
      checkins?: { day: number }[];
      plans?: { fields: unknown; approved_at: string | null; created_at: string }[];
    };
    return {
      patient: PatientRowSchema.parse(rest),
      hospitalName: hospitals?.name ?? "the hospital",
      sent: (checkins ?? []).map((c) => c.day),
      plan: approvedFields(plans ?? []),
    };
  });
}

export const GET = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const secret = env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !given || !same(given, secret)) throw new HttpError(401, "Not allowed.");

  if (env.MESSAGING_PAUSED) return Response.json({ ok: true, paused: true });
  // Family messages still waiting for a retry go first, then any red flag nobody called.
  await drainInbound(handleInbound, { limit: 50 });
  await escalateAllOverdue(requestId).catch(() => log.error("cron_escalation_failed", { requestId }));
  const now = Date.now();
  const todayIst = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const counts = { checkins: 0, medicines: 0, visits: 0 };
  // One phone linked to several patients (a relative, or a tester scanning
  // many cards) gets at most one of each kind per day, for its newest patient,
  // the same patient its replies go to.
  const reached = { checkin: new Set<string>(), medicines: new Set<string>(), visit: new Set<string>() };

  for (const { patient, hospitalName, sent, plan } of await activePatients()) {
    try {
      // Days follow the plan: wounds 3/6/9/12/15; short courses the day after the medicines end.
      const day = dueCheckinDay(patient.discharge_date, now, sent, scheduleFor(patient.procedure, plan));
      if (day) {
        const r = await insertCheckin(systemStaff(patient), patient, day);
        if (!("duplicate" in r) && (await sendCheckinPrompt(patient, day, hospitalName, requestId, reached.checkin))) counts.checkins += 1;
      }
      if (!plan) continue;
      const meds = medicineReminder(plan, patient.language, daysSinceDischarge(patient.discharge_date, now));
      const daySince = daysSinceDischarge(patient.discharge_date, now);
      if (meds && (await sendToFamily(patient, meds, requestId, reached.medicines, medicineSms(plan, patient.language, daySince)))) counts.medicines += 1;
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
