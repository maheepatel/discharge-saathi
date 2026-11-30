import "server-only";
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
