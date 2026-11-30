import { requireStaffPage } from "@/lib/auth/guard";
import { DictationForm } from "./dictation-form";

export const metadata = { title: "Intake" };

// Today in India (IST), as YYYY-MM-DD.
function istToday(): string {
  return new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export default async function IntakePage() {
  await requireStaffPage();
  return (
    <main className="max-w-3xl">
      <h1 className="text-2xl font-bold">New discharge</h1>
      <p className="mt-1 text-sm text-muted">
        Dictate with Wispr Flow into the box, or paste the discharge summary text. A nurse checks every field before
        anything is sent. Don&apos;t include Aadhaar numbers: they are removed automatically.
      </p>
      <DictationForm today={istToday()} />
    </main>
  );
}
