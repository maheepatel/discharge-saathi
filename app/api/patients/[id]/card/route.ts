import QRCode from "qrcode";
import { getLatestPlan } from "@/lib/db/plans";
import { DEMO_HOSPITAL } from "@/lib/demo/fixtures";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";
import { issueJoinCode } from "@/lib/stubs/part-b";

// Issues a fresh card code for an approved patient and returns everything the
// printed discharge card needs. The QR is drawn here, never by an outside service.
export const POST = withRoute(async (req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  const draft = await getLatestPlan(staff, id);
  if (!draft) throw new HttpError(404, "Patient not found.");
  if (!draft.approved) throw new HttpError(409, "Approve the plan before printing the card.");

  const { code, expiresAt } = await issueJoinCode(staff, draft.patient);
  const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(req.url).origin;
  const startUrl = `${origin}/start/${code}`;
  const qr = await QRCode.toDataURL(startUrl, { errorCorrectionLevel: "M", margin: 1, width: 360 });
  const whatsapp = DEMO_HOSPITAL.whatsappE164; // Supabase mode: hospitals.whatsapp number (Part B, 0002)

  log.info("card_issued", { requestId, patientId: id });
  return Response.json(
    {
      code,
      expiresAt,
      startUrl,
      qr,
      hospitalName: DEMO_HOSPITAL.name,
      whatsapp,
      language: draft.patient.language,
      followUpDate: draft.fields.followUpDate,
    },
    { headers: { "cache-control": "no-store" } },
  );
});
