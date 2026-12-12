import { sendDoseReminder } from "@/lib/agent/whatsapp-agent";
import { daysSinceDischarge } from "@/lib/checkins/schedule";
import { env } from "@/lib/config/env";
import { activePatients, requireCronSecret } from "@/lib/cron/active-patients";
import { istNow, slotForIstHour } from "@/lib/agent/dose-reminders";
import { SLOTS, type Slot } from "@/lib/text/medicine-chart";
import { withRoute } from "@/lib/http/errors";
import { log } from "@/lib/log";

// Medicine reminder at each dose time: vercel.json runs this at about 08:00,
// 13:00 and 20:00 IST (?slot=morning|afternoon|night; without it the slot
// comes from the Indian clock). Each patient gets ONLY that time's tablets,
// every day until each course ends, with Taken / Not taken buttons.
// A reminder already sent for this patient, day and time is never repeated.
// Auth: "Authorization: Bearer <CRON_SECRET>".

export const GET = withRoute(async (req, _ctx: unknown, { requestId }) => {
  requireCronSecret(req);
  if (env.MESSAGING_PAUSED) return Response.json({ ok: true, paused: true });
  const now = Date.now();
  const ist = istNow(now);
  const asked = new URL(req.url).searchParams.get("slot");
  const slot: Slot = SLOTS.includes(asked as Slot) ? (asked as Slot) : slotForIstHour(ist.hour);
  const reached = new Set<string>(); // one phone, one reminder per run (its newest patient)
  let sent = 0;
  for (const { patient, plan } of await activePatients()) {
    if (!plan) continue;
    try {
      if (await sendDoseReminder(patient, plan, slot, ist.date, daysSinceDischarge(patient.discharge_date, now), requestId, reached)) sent += 1;
    } catch {
      log.error("dose_reminder_failed", { requestId });
    }
  }
  log.info("cron_doses", { requestId, slot, sent });
  return Response.json({ ok: true, slot, sent });
});
