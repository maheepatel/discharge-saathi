import QRCode from "qrcode";
import { getLatestPlan } from "@/lib/db/plans";
import { getHospital } from "@/lib/db/hospital";
import { HttpError, withRoute } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { requireStaff } from "@/lib/http/require-staff";
import { log } from "@/lib/log";
import { issueJoinCode } from "@/lib/stubs/part-b";

// Issues a fresh card code for an approved patient and returns everything the
// QR block on the printed discharge report needs. The QR is drawn here, never by an outside service.
export const POST = withRoute(async (_req, ctx: { params: Promise<{ id: string }> }, { requestId }) => {
  const staff = await requireStaff({ roles: ["nurse", "doctor", "admin"] });
  rateLimit("ai", staff.userId);
  const { id } = await ctx.params;
  const draft = await getLatestPlan(staff, id);
  if (!draft) throw new HttpError(404, "Patient not found.");
  if (!draft.approved) throw new HttpError(409, "Approve the plan before printing the card.");

  const hospital = await getHospital(staff);
  if (!hospital.whatsappE164) throw new HttpError(409, "Add the hospital's WhatsApp number first (see docs/GO_LIVE.md).");
  const { code, expiresAt } = await issueJoinCode(staff, draft.patient);
  // Scanning opens WhatsApp with "START <code>" already typed: the family just taps Send.
  const startUrl = `https://wa.me/${hospital.whatsappE164.replace(/\D/g, "")}?text=${encodeURIComponent(`START ${code}`)}`;
  const qr = await QRCode.toDataURL(startUrl, { errorCorrectionLevel: "M", margin: 1, width: 360 });

  log.info("card_issued", { requestId, patientId: id });
  return Response.json(
    {
      code,
      expiresAt,
      startUrl,
      qr,
      hospitalName: hospital.name,
      whatsapp: hospital.whatsappE164,
      language: draft.patient.language,
      followUpDate: draft.fields.followUpDate,
    },
    { headers: { "cache-control": "no-store" } },
  );
});
