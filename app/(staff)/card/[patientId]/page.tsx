import { redirect } from "next/navigation";

// The family's WhatsApp QR now prints on the discharge report itself (one
// paper). Old links to the separate card page land on the report.
export default async function CardPage({ params }: { params: Promise<{ patientId: string }> }) {
  const { patientId } = await params;
  redirect(`/confirm/${encodeURIComponent(patientId)}`);
}
