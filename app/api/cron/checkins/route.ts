import { createHash, timingSafeEqual } from "node:crypto";
import { sendCheckinPrompt, systemStaff } from "@/lib/agent/whatsapp-agent";
import { dueCheckinDay } from "@/lib/checkins/schedule";
import { env } from "@/lib/config/env";
import { insertCheckin } from "@/lib/db/checkins";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { DEMO_HOSPITAL } from "@/lib/demo/fixtures";
import { HttpError, withRoute } from "@/lib/http/errors";
import { log } from "@/lib/log";

// Daily follow-up job: sends every check-in that is due today (day 1, 3, 7, 14
// after discharge) and not sent yet. Call once a day from any scheduler with
// header "Authorization: Bearer <CRON_SECRET>" (Vercel Cron does this itself).

const same = (a: string, b: string) => {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

async function activePatients(): Promise<{ patient: PatientRow; hospitalName: string; sent: number[] }[]> {
  if (env.DEMO_MODE) {
    const s = demoStore();
    return s.patients
      .filter((p) => p.status === "approved" || p.status === "onboarded")
      .map((p) => ({ patient: p, hospitalName: DEMO_HOSPITAL.name, sent: s.checkins.filter((c) => c.patient_id === p.id).map((c) => c.day) }));
  }
  const db = createSupabaseAdminClient();
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db
    .from("patients")
    .select("id, hospital_id, display_name, phone_e164, language, procedure, discharge_date, status, hospitals(name), checkins(day)")
    .in("status", ["approved", "onboarded"])
    .limit(500);
  if (error) throw new Error(`cron patients query failed: ${error.code}`);
  return (data ?? []).map((row) => {
    const { hospitals, checkins, ...rest } = row as typeof row & { hospitals?: { name?: string } | null; checkins?: { day: number }[] };
    return { patient: PatientRowSchema.parse(rest), hospitalName: hospitals?.name ?? "the hospital", sent: (checkins ?? []).map((c) => c.day) };
  });
}

export const GET = withRoute(async (req, _ctx: unknown, { requestId }) => {
  const secret = env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !given || !same(given, secret)) throw new HttpError(401, "Not allowed.");

  const now = Date.now();
  let sent = 0;
  for (const { patient, hospitalName, sent: done } of await activePatients()) {
    const day = dueCheckinDay(patient.discharge_date, now, done);
    if (!day) continue;
    const r = await insertCheckin(systemStaff(patient), patient, day);
    if ("duplicate" in r) continue;
    await sendCheckinPrompt(patient, day, hospitalName, requestId);
    sent += 1;
  }
  log.info("cron_checkins", { requestId, sent });
  return Response.json({ ok: true, sent });
});
