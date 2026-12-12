import { Card, PageHeader } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { getHospital } from "@/lib/db/hospital";
import { HospitalForm } from "./hospital-form";

// Hospital settings: the name and numbers used on every report, QR card,
// WhatsApp message and printout. The app is general purpose: any hospital or
// clinic sets its own details here.

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const staff = await requireStaffPage();
  const h = await getHospital(staff);
  const canEdit = staff.mode === "demo" || staff.role === "admin";
  return (
    <main className="space-y-5">
      <PageHeader
        eyebrow="Hospital"
        title="Settings"
        meta={<span>Shown on reports, QR cards, printouts and WhatsApp messages. {canEdit ? "" : "Only a hospital admin can change these."}</span>}
      />
      <Card className="max-w-2xl p-5">
        <HospitalForm
          canEdit={canEdit}
          initial={{ name: h.name, city: h.city ?? "", address: h.address ?? "", wardPhoneE164: h.wardPhoneE164 ?? "", whatsappE164: h.whatsappE164 ?? "" }}
          opd={{ days: [...(h.opd?.days ?? [1, 2, 3, 4, 5, 6])], sessions: h.opd?.sessions ?? [{ from: 600, to: 780 }, { from: 1020, to: 1140 }], slotMinutes: h.opd?.slotMinutes ?? 15 }}
        />
      </Card>
      <Card className="max-w-2xl p-5 text-sm text-muted">
        <p>
          <b className="text-ink">Signed in as</b> {staff.displayName} ({staff.role}){staff.mode === "demo" ? ", demo mode: changes stay until the server restarts." : "."}
        </p>
        <p className="mt-1">To add staff or change a role, the owner adds them in Supabase (see docs/HANDOVER.md).</p>
      </Card>
    </main>
  );
}
