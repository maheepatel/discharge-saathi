import "server-only";
import { z } from "zod";
import { placeAlertCall } from "@/lib/channels/voice-call";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/db/supabase-server";
import { demoStore } from "@/lib/demo/store";
import { callStageDue } from "@/lib/flags/core";
import { log } from "@/lib/log";

// Emergency call ladder for red flags nobody acted on:
//   0 min  SMS to the ward and on-call team (flags.ts, on creation) + family SMS
//   10 min phone call to the on-call nurse(s) and ward phone
//   20 min phone call to the doctor(s)
//   2 h    SMS escalation (flags.ts)
// "Mark called" on the dashboard or pressing 1 on a call stops the ladder.
// Runs from the 5-minute cron, WhatsApp traffic and open dashboards.

function windows(): { nurseMs: number; doctorMs: number } {
  const nurse = env.DEMO_MODE ? Math.min(env.ALERT_CALL_NURSE_AFTER_MIN, 1) : env.ALERT_CALL_NURSE_AFTER_MIN;
  const doctor = Math.max(nurse + 1, env.DEMO_MODE ? Math.min(env.ALERT_CALL_DOCTOR_AFTER_MIN, 2) : env.ALERT_CALL_DOCTOR_AFTER_MIN);
  return { nurseMs: nurse * 60_000, doctorMs: doctor * 60_000 };
}

/** What the call says. First name and reason only, like the SMS. */
export function callMessage(name: string, dischargeIso: string, reasons: readonly string[], createdAt: string, now: number): string {
  const first = name.trim().split(/\s+/)[0] || "A patient";
  const day = Math.max(0, Math.floor((now - Date.parse(`${dischargeIso}T00:00:00+05:30`)) / 86_400_000));
  const mins = Math.max(1, Math.round((now - Date.parse(createdAt)) / 60_000));
  const why = reasons.slice(0, 2).join(", ").slice(0, 120) || "a danger sign";
  return `Red alert from Discharge Saathi. ${first}, day ${day} after discharge, reported ${why}. Nobody has called the family for ${mins} minutes.`;
}

async function phonesFor(hospitalId: string, stage: 1 | 2): Promise<string[]> {
  if (env.DEMO_MODE) return env.DEMO_ALERT_PHONE ? [env.DEMO_ALERT_PHONE] : [];
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const [{ data: h }, { data: team }] = await Promise.all([
    admin.from("hospitals").select("ward_phone_e164").eq("id", hospitalId).maybeSingle(),
    admin.from("staff").select("phone_e164, role").eq("hospital_id", hospitalId).eq("receives_escalations", true).not("phone_e164", "is", null).limit(20),
  ]);
  const rows = (team ?? []) as { phone_e164: string; role: string }[];
  const nurses = [h?.ward_phone_e164 as string | null, ...rows.filter((r) => r.role !== "doctor").map((r) => r.phone_e164)];
  const doctors = rows.filter((r) => r.role === "doctor").map((r) => r.phone_e164);
  const pick = stage === 1 ? nurses : doctors.length ? doctors : nurses;
  return [...new Set(pick.filter((p): p is string => Boolean(p)))];
}

const Row = z.object({
  id: z.uuid(),
  level: z.enum(["red", "amber"]),
  created_at: z.string(),
  called_at: z.string().nullable(),
  escalated_at: z.string().nullable(),
  call_stage: z.number().int(),
  acknowledged_at: z.string().nullable(),
  evidence: z.object({ reasons: z.array(z.string()).optional() }).catch({}).nullable().optional(),
  patients: z.object({ hospital_id: z.uuid(), display_name: z.string(), discharge_date: z.string() }).nullable(),
});

/** One pass of the ladder. Returns how many calls were placed. Never throws. */
export async function runCallLadder(requestId: string, now = Date.now()): Promise<number> {
  const { nurseMs, doctorMs } = windows();
  let calls = 0;
  try {
    if (env.DEMO_MODE) {
      const store = demoStore();
      for (const f of store.flags) {
        const stage = callStageDue(f, now, nurseMs, doctorMs);
        if (!stage) continue;
        f.call_stage = stage;
        const p = store.patients.find((x) => x.id === f.patient_id);
        const msg = callMessage(p?.display_name ?? "", p?.discharge_date ?? new Date(now).toISOString().slice(0, 10), f.evidence?.reasons ?? [], f.created_at, now);
        for (const phone of await phonesFor(p?.hospital_id ?? "", stage)) if (await placeAlertCall(phone, msg, f.id, requestId)) calls += 1;
        log.warn("alert_call_stage", { requestId, stage, calls });
      }
      return calls;
    }
    const admin = createSupabaseAdminClient();
    if (!admin) return 0;
    const { data, error } = await admin
      .from("flags")
      .select("id, level, created_at, called_at, escalated_at, call_stage, acknowledged_at, evidence, patients(hospital_id, display_name, discharge_date)")
      .eq("level", "red")
      .is("called_at", null)
      .is("acknowledged_at", null)
      .lt("call_stage", 2)
      .lte("created_at", new Date(now - nurseMs).toISOString())
      .limit(50);
    if (error) {
      // Most likely migration 0013 isn't run yet: calls are off, everything else works.
      log.error("alert_call_query_failed", { requestId, code: error.code });
      return 0;
    }
    for (const raw of data ?? []) {
      const parsed = Row.safeParse(raw);
      if (!parsed.success || !parsed.data.patients) continue;
      const f = parsed.data;
      const stage = callStageDue(f, now, nurseMs, doctorMs);
      if (!stage) continue;
      // Claim the stage first so two sweeps never ring twice.
      const { data: claimed } = await admin.from("flags").update({ call_stage: stage }).eq("id", f.id).eq("call_stage", f.call_stage).select("id");
      if (!claimed?.length) continue;
      const msg = callMessage(f.patients!.display_name, f.patients!.discharge_date, f.evidence?.reasons ?? [], f.created_at, now);
      for (const phone of await phonesFor(f.patients!.hospital_id, stage)) if (await placeAlertCall(phone, msg, f.id, requestId)) calls += 1;
      log.warn("alert_call_stage", { requestId, stage, calls });
    }
  } catch (err) {
    log.error("alert_call_ladder_failed", { requestId, error: err instanceof Error ? err.name : "unknown" });
  }
  return calls;
}

/** Someone pressed 1 on an alert call: stop further calls. True when this press counted. */
export async function acknowledgeByPhone(flagId: string, now = Date.now()): Promise<boolean> {
  const stamp = new Date(now).toISOString();
  if (env.DEMO_MODE) {
    const f = demoStore().flags.find((x) => x.id === flagId);
    if (!f || f.acknowledged_at || f.called_at) return false;
    f.acknowledged_at = stamp;
    f.acknowledged_via = "phone call";
    return true;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return false;
  const { data } = await admin.from("flags").update({ acknowledged_at: stamp, acknowledged_via: "phone call" }).eq("id", flagId).is("acknowledged_at", null).select("id");
  return Boolean(data?.length);
}
