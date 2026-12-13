import { z } from "zod";
import { updateHospital } from "@/lib/db/hospital";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";

// Hospital settings. Admins only (demo: the demo user may try it). RLS also
// limits the update to the admin's own hospital row.
const phone = z.union([z.literal(""), z.string().trim().regex(/^\+[1-9][0-9]{7,14}$/, "Use +91 followed by the number, no spaces.")]);
const Body = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80),
  address: z.string().trim().max(300),
  wardPhoneE164: phone,
  whatsappE164: phone,
  opd: z
    .object({
      days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one OPD day.").max(7),
      sessions: z.array(z.object({ from: z.number().int().min(0).max(1440), to: z.number().int().min(0).max(1440) }).refine((x) => x.to > x.from, "OPD end time must be after the start time.")).min(1).max(4),
      slotMinutes: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(60)]),
    })
    .optional(),
});

export const PATCH = withRoute(async (req, _ctx, { requestId }) => {
  const staff = await requireStaff();
  if (staff.mode !== "demo" && staff.role !== "admin") throw new HttpError(403, "Only a hospital admin can change these settings.");
  rateLimit("ai", staff.userId);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, body.error.issues[0]?.message ?? "Check the fields.");
  const ok = await updateHospital(staff, body.data);
  if (!ok) throw new HttpError(503, "Could not save. Has migration 0011 been run?");
  log.info("hospital_settings_saved", { requestId });
  return Response.json({ ok: true });
});
