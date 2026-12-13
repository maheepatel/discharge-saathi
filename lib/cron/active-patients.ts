import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { PlanFieldsSchema, type PlanFields } from "@/lib/ai/schemas";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { PatientRowSchema, type PatientRow } from "@/lib/db/types";
import { demoStore } from "@/lib/demo/store";
import { demoHospitalName } from "@/lib/db/hospital";
import { HttpError } from "@/lib/http/errors";

// Shared by the scheduled jobs: who is in follow-up, and the CRON_SECRET check.

export const same = (a: string, b: string) => {
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(a), h(b));
};

export type Active = { patient: PatientRow; hospitalName: string; sent: number[]; plan: PlanFields | null };

const approvedFields = (plans: { fields: unknown; approved_at: string | null; created_at: string }[]) => {
  const latest = plans.filter((p) => p.approved_at).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const parsed = PlanFieldsSchema.safeParse(latest?.fields);
  return parsed.success ? parsed.data : null;
};

export async function activePatients(): Promise<Active[]> {
  if (env.DEMO_MODE) {
    const s = demoStore();
    return [...s.patients]
      .reverse() // newest first, like the database query
      .filter((p) => p.status === "approved" || p.status === "onboarded")
      .map((p) => ({
        patient: p,
        hospitalName: demoHospitalName(),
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


/** Header "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends it), compared in constant time. */
export function requireCronSecret(req: Request): void {
  const secret = env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !given || !same(given, secret)) throw new HttpError(401, "Not allowed.");
}
