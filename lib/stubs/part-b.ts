import "server-only";
import { randomBytes } from "node:crypto";
import { env } from "@/lib/config/env";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/db/supabase-server";
import { demoStore } from "@/lib/demo/store";
import { generateJoinCode, hashJoinCode } from "@/lib/stubs/join-code";
import type { CheckinDay } from "@/lib/checkins/schedule";
import { insertCheckin } from "@/lib/db/checkins";
import type { PatientRow, StaffContext } from "@/lib/db/types";
import { log } from "@/lib/log";
import { sendSms } from "@/lib/channels/sms";
import { getHospital } from "@/lib/db/hospital";

// TEMPORARY stand-in for Part B's `startCheckin` (lib/checkins/conversation.ts,
// contract in PRD §13.2). It records the check-in but sends nothing to the
// family: sending, TTS and replies are Part B's. When part-b lands, import
// startCheckin from "@/lib/checkins/conversation" instead and delete this file.
export async function startCheckin(
  staff: StaffContext,
  patient: PatientRow,
  day: CheckinDay,
  requestId: string,
): Promise<{ checkinId: string } | { duplicate: true }> {
  const r = await insertCheckin(staff, patient, day);
  if ("checkinId" in r) log.info("checkin_recorded_stub", { requestId, checkinId: r.checkinId, day, sent: false });
  return r;
}

// TEMPORARY stand-in for Part B's `sendStaffAlert` (lib/channels/send.ts).
// Logs that an alert would go out; Part B sends it on WhatsApp to staff with
// receives_escalations. Never put a patient name in `text`.
export async function sendStaffAlert(staff: StaffContext, text: string, requestId: string): Promise<void> {
  // Escalation goes by SMS to the ward phone, so it works even when WhatsApp is down.
  const { wardPhoneE164 } = await getHospital(staff);
  const sent = wardPhoneE164 ? await sendSms(wardPhoneE164, `Discharge-Saathi: ${text}`, requestId) : false;
  log.warn("staff_alert", { requestId, hospital: staff.hospitalId, sms: sent });
}

// TEMPORARY stand-in for Part B's `issueJoinCode` (lib/identity/join-code.ts).
// Issues a fresh single-use code for the printed card and voids older unused
// ones for the same patient. Only the hash is stored.
const g = globalThis as typeof globalThis & { __dsJoinPepper?: string };
function pepper(): string {
  if (env.DEMO_SESSION_SECRET) return env.DEMO_SESSION_SECRET;
  g.__dsJoinPepper ??= randomBytes(32).toString("hex");
  return g.__dsJoinPepper;
}

const JOIN_CODE_DAYS = 14;

export async function issueJoinCode(staff: StaffContext, patient: PatientRow): Promise<{ code: string; expiresAt: string }> {
  if (patient.hospital_id !== staff.hospitalId) throw new Error("cross-hospital join code refused");
  const code = generateJoinCode();
  const code_hash = hashJoinCode(code, pepper());
  const expiresAt = new Date(Date.now() + JOIN_CODE_DAYS * 86_400_000).toISOString();
  if (staff.mode === "demo") {
    const store = demoStore();
    store.joinCodes = store.joinCodes.filter((c) => !(c.patient_id === patient.id && c.used_at === null));
    store.joinCodes.push({ patient_id: patient.id, code_hash, expires_at: expiresAt, used_at: null });
    return { code, expiresAt };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("Supabase is not configured");
  // Void older unused codes, so only the newest printed QR works (as in demo).
  // Staff have no UPDATE policy on join_codes, so this uses the server-only
  // admin client, scoped to a patient already checked to be this hospital's.
  await createSupabaseAdminClient()
    ?.from("join_codes")
    .update({ expires_at: new Date().toISOString() })
    .eq("patient_id", patient.id)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString());
  const { error } = await supabase
    .from("join_codes")
    .insert({ patient_id: patient.id, code_hash, expires_at: expiresAt, created_by: staff.userId });
  if (error) throw new Error(`join code insert failed: ${error.code}`);
  return { code, expiresAt };
}

/**
 * TEMPORARY stand-in for Part B's redeemJoinCode. "START <code>" from a phone:
 * a valid, unused, unexpired code links that phone to the patient (with
 * WhatsApp opt-in) and is used up. Returns the patient id, with already=true
 * when this same phone already used this code (sent START twice). Throws when
 * the database can't be read, so the message is retried instead of being
 * answered "code doesn't work".
 */
export type Redeemed = { patientId: string; already: boolean };
export async function redeemJoinCode(code: string, phoneE164: string, demo: boolean): Promise<Redeemed | null> {
  const code_hash = hashJoinCode(code.toUpperCase(), pepper());
  const now = new Date();
  if (demo) {
    const store = demoStore();
    const jc = store.joinCodes.find((c) => c.code_hash === code_hash);
    if (!jc) return null;
    if (jc.used_at) {
      const mine = store.contacts.some((c) => c.patient_id === jc.patient_id && c.phone_e164 === phoneE164 && !c.opted_out);
      return mine ? { patientId: jc.patient_id, already: true } : null;
    }
    if (new Date(jc.expires_at) < now) return null;
    jc.used_at = now.toISOString();
    // START again after STOP turns messages back on for this patient.
    const existing = store.contacts.find((c) => c.patient_id === jc.patient_id && c.phone_e164 === phoneE164);
    if (existing) existing.opted_out = false;
    else store.contacts.push({ patient_id: jc.patient_id, phone_e164: phoneE164 });
    return { patientId: jc.patient_id, already: false };
  }
  const db = createSupabaseAdminClient();
  if (!db) return null;
  const { data: jc, error } = await db
    .from("join_codes")
    .select("id, patient_id, expires_at, used_at, used_by_phone_e164")
    .eq("code_hash", code_hash)
    .maybeSingle();
  if (error) throw new Error(`join code lookup failed: ${error.code}`);
  if (!jc) return null;
  if (jc.used_at) return jc.used_by_phone_e164 === phoneE164 ? { patientId: jc.patient_id as string, already: true } : null;
  if (new Date(jc.expires_at) < now) return null;
  await db.from("join_codes").update({ used_at: now.toISOString(), used_by_phone_e164: phoneE164 }).eq("id", jc.id).is("used_at", null);
  await db
    .from("patient_contacts")
    .upsert(
      { patient_id: jc.patient_id, phone_e164: phoneE164, relation: "other", verified_by: "join_code", whatsapp_opt_in_at: now.toISOString() },
      { onConflict: "patient_id,phone_e164" },
    );
  return { patientId: jc.patient_id as string, already: false };
}
