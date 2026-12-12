import { z } from "zod";
import { listAppointments, setAppointmentStatus } from "@/lib/appointments/store";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";

// Staff confirm, finish, cancel or mark a booked visit as no-show. Scoped to
// the caller's hospital inside setAppointmentStatus.
const Body = z.object({ status: z.enum(["confirmed", "done", "cancelled", "no_show"]) });

export const PATCH = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, "Appointment not found.");
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "Unknown status.");
  // Only forward moves: booked -> confirmed/cancelled; confirmed -> done/no-show/cancelled.
  const current = (await listAppointments(staff.hospitalId, { limit: 500 })).find((a) => a.id === id);
  if (!current) throw new HttpError(404, "Appointment not found.");
  const allowed: Record<string, string[]> = { booked: ["confirmed", "cancelled"], confirmed: ["done", "no_show", "cancelled"] };
  if (!allowed[current.status]?.includes(body.data.status)) throw new HttpError(409, `This visit is already ${current.status.replace("_", "-")}.`);
  if (!(await setAppointmentStatus(id, staff.hospitalId, body.data.status))) throw new HttpError(404, "Appointment not found.");
  log.info("appointment_status", { requestId, status: body.data.status });
  return Response.json({ ok: true });
});
