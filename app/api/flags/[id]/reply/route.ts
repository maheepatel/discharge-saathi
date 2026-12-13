import { z } from "zod";
import { sendStaffReply } from "@/lib/agent/whatsapp-agent";
import { getPatient } from "@/lib/db/checkins";
import { getHospital } from "@/lib/db/hospital";
import { flagPatientId, markFlagCalled } from "@/lib/flags/flags";
import { HttpError, withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { stripAadhaar } from "@/lib/intake/sanitize";
import { log } from "@/lib/log";

const Body = z.object({ text: z.string().trim().min(2).max(600) }).strict();

// A nurse or doctor answers a family's question from the dashboard. The reply
// goes out in the family's language (voice + text, SMS fallback) and the card
// is marked handled. A clinician wrote it, so no model touches its meaning
// beyond translation.
export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  const { text } = await parseJsonBody(req, Body, { maxBytes: 4096 });
  const patientId = await flagPatientId(staff, id);
  const patient = patientId ? await getPatient(staff, patientId) : null;
  if (!patient) throw new HttpError(404, "Flag not found.");
  const hospital = await getHospital(staff);
  const delivered = await sendStaffReply(patient, staff.displayName || (staff.role === "doctor" ? "Doctor" : "Nurse"), hospital.name, stripAadhaar(text), requestId);
  await markFlagCalled(staff, id);
  log.info("flag_replied", { requestId, flagId: id, delivered });
  return Response.json({ ok: true, delivered });
});
