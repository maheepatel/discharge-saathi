import "server-only";
import { randomBytes } from "node:crypto";
import { env } from "@/lib/config/env";
import { createSupabaseServerClient } from "@/lib/db/supabase-server";
import { demoStore } from "@/lib/demo/store";
import { generateJoinCode, hashJoinCode } from "@/lib/stubs/join-code";
import type { CheckinDay } from "@/lib/checkins/schedule";
import { insertCheckin } from "@/lib/db/checkins";
import type { PatientRow, StaffContext } from "@/lib/db/types";
import { log } from "@/lib/log";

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
  log.warn("staff_alert_stub", { requestId, hospital: staff.hospitalId, length: text.length, sent: false });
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
  const { error } = await supabase
    .from("join_codes")
    .insert({ patient_id: patient.id, code_hash, expires_at: expiresAt, created_by: staff.userId });
  if (error) throw new Error(`join code insert failed: ${error.code}`);
  return { code, expiresAt };
}
