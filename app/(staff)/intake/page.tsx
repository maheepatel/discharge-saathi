import { PageHeader, STEPS, Stepper } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { features } from "@/lib/config/env";
import { IntakeForm } from "./intake-form";

export const metadata = { title: "New discharge" };

// Today in India (IST), as YYYY-MM-DD.
function istToday(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export default async function IntakePage() {
  await requireStaffPage();
  return (
    <main className="mx-auto max-w-3xl space-y-6">
      <Stepper steps={STEPS} current={0} />
      <PageHeader eyebrow="Step 1 of 4" title="New discharge" meta={<span>About 1 minute · Aadhaar numbers are removed automatically</span>} />
      <IntakeForm today={istToday()} wispr={features.wisprStt} />
    </main>
  );
}
