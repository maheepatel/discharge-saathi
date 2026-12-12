import { z } from "zod";
import { env } from "@/lib/config/env";
import { daysSinceDischarge, dueCheckinDay, type CheckinDay } from "@/lib/checkins/schedule";
import { scheduleFor } from "@/lib/checkins/plan-schedule";
import { getPatient, insertCheckin, sentCheckinDays } from "@/lib/db/checkins";
import { DEMO_SCENARIOS, DEMO_SCENARIO_IDS } from "@/lib/demo/canned";
import { demoStore } from "@/lib/demo/store";
import { createFlag } from "@/lib/flags/flags";
import { HttpError, withRoute } from "@/lib/http/errors";
import { parseJsonBody } from "@/lib/http/parse-body";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { detectEmergency } from "@/lib/triage/emergency";
import { triage } from "@/lib/triage/rules-engine";
import { careTypeOf, RULEBOOKS } from "@/lib/agent/care";
import { PlanFieldsSchema } from "@/lib/ai/schemas";

const Body = z.object({ patientId: z.uuid(), scenario: z.enum(DEMO_SCENARIO_IDS) }).strict();

// DEMO ONLY: pretend the family answered a check-in with a recorded reply,
// then run the real emergency check and rules engine. Lets the dashboard,
// flags and escalation be tested before Part B's voice pipeline exists.
export const POST = withRoute(async (req, _ctx: unknown, { requestId }) => {
  if (!env.DEMO_MODE) throw new HttpError(404, "Not found.");
  const staff = await requireStaff();
  if (staff.mode !== "demo") throw new HttpError(404, "Not found.");
  rateLimit("ai", staff.userId);
  const { patientId, scenario } = await parseJsonBody(req, Body, { maxBytes: 1024 });

  const patient = await getPatient(staff, patientId);
  if (!patient) throw new HttpError(404, "Patient not found.");
  if (patient.status === "draft") throw new HttpError(409, "Approve the plan first.");
  const s = DEMO_SCENARIOS.find((x) => x.id === scenario)!;

  // Attach to the check-in that is due, or record one for today's day.
  // The patient's own rulebook (dengue, surgery, C-section, ...) and schedule, as on WhatsApp.
  const plan = demoStore().plans.filter((p) => p.patient_id === patient.id).at(-1);
  const fields = PlanFieldsSchema.safeParse(plan?.fields);
  const days = scheduleFor(patient.procedure, fields.success ? fields.data : null, plan?.raw_text);
  const sent = (await sentCheckinDays(staff, [patient.id])).get(patient.id) ?? [];
  const day: CheckinDay = dueCheckinDay(patient.discharge_date, Date.now(), sent, days) ?? sent.at(-1) ?? days[0] ?? 3;
  const ins = await insertCheckin(staff, patient, day);
  const checkin = demoStore().checkins.find((c) => c.patient_id === patient.id && c.day === day);

  const book = RULEBOOKS[careTypeOf(patient.procedure, fields.success ? fields.data : null, plan?.raw_text)];
  const emergency = detectEmergency(s.transcript).emergency;
  const result = triage(book, s.answers, {
    emergency,
    finalAttempt: true,
    day: daysSinceDischarge(patient.discharge_date, Date.now()),
  });
  if (result.status !== "complete") throw new HttpError(500, "Triage did not complete.");

  let flagId: string | null = null;
  if (result.level !== "green") {
    flagId = await createFlag(staff, patient, {
      level: result.level,
      ruleIds: result.firedRules,
      reasons: result.reasons,
      transcript: s.transcript,
      checkinId: "checkinId" in ins ? ins.checkinId : (checkin?.id ?? null),
    });
  }
  return Response.json({ level: result.level, rules: result.firedRules, flagId, day, requestId }, { status: 201 });
});
