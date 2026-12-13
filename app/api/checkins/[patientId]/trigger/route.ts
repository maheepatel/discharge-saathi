import { z } from "zod";
import { canTriggerCheckin, MAX_CHECKIN_DAY, type CheckinDay } from "@/lib/checkins/schedule";
import { getPatient, sentCheckinDays } from "@/lib/db/checkins";
import { HttpError, withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { startCheckin } from "@/lib/stubs/part-b";
import { sendCheckinPrompt } from "@/lib/agent/whatsapp-agent";
import { getHospital } from "@/lib/db/hospital";

// Any day 1-30; the patient's own days come from lib/checkins/plan-schedule.ts.
const Body = z
  .object({
    day: z.number().int().min(1).max(MAX_CHECKIN_DAY),
  })
  .strict();

// Demo button: send the day-N check-in to one patient.
export const POST = withRoute(async (req, ctx: { params: Promise<{ patientId: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { patientId } = await ctx.params;
  const { day } = await parseJsonBody(req, Body, { maxBytes: 1024 });

  // Another hospital's patient looks exactly like a missing one.
  const patient = await getPatient(staff, patientId);
  if (!patient) throw new HttpError(404, "Patient not found.");

  const sent = (await sentCheckinDays(staff, [patient.id])).get(patient.id) ?? [];
  const allowed = canTriggerCheckin(patient.status, day satisfies CheckinDay, sent);
  if (!allowed.ok) throw new HttpError(409, allowed.reason);

  const r = await startCheckin(staff, patient, day, requestId);
  if ("duplicate" in r) throw new HttpError(409, `The day ${day} check-in was already sent.`);
  // Actually send it on WhatsApp (voice + text) to the mother and linked family.
  const hospital = await getHospital(staff);
  const delivered = await sendCheckinPrompt(patient, day, hospital.name, requestId);
  return Response.json({ checkinId: r.checkinId, day, delivered }, { status: 202 });
});
