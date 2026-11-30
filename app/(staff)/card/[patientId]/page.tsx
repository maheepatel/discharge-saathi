import { notFound } from "next/navigation";
import { Banner, PageHeader } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { getLatestPlan } from "@/lib/db/plans";
import { CardSheet } from "./card-sheet";

export const metadata = { title: "Discharge card" };

export default async function CardPage({ params }: { params: Promise<{ patientId: string }> }) {
  const staff = await requireStaffPage();
  const { patientId } = await params;
  const draft = await getLatestPlan(staff, patientId);
  if (!draft) notFound();

  return (
    <main className="space-y-6">
      <div className="print:hidden">
        <PageHeader eyebrow="Discharge card" title={draft.patient.display_name} meta={<span>Hand this to the family at discharge</span>} />
      </div>
      {draft.approved ? (
        <CardSheet patientId={patientId} />
      ) : (
        <Banner tone="amber" title="Approve the plan first">
          The card links the family&apos;s WhatsApp to this plan, so it can only be printed after a nurse approves it.
        </Banner>
      )}
    </main>
  );
}
