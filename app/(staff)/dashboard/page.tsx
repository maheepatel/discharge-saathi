import Link from "next/link";
import { requireStaffPage } from "@/lib/auth/guard";
import { listOpenFlags, listPatients } from "@/lib/db/queries";
import type { PatientStatus } from "@/lib/db/types";
import { maskPhone } from "@/lib/text/normalize";

export const metadata = { title: "Dashboard" };

const LANGUAGE_LABEL = { "hi-IN": "Hindi", "ta-IN": "Tamil" } as const;

const STATUS_LABEL: Record<PatientStatus, string> = {
  draft: "Draft: needs review",
  approved: "Approved",
  onboarded: "Onboarded",
  needs_explaining: "Needs explaining",
  closed: "Closed",
};

function dayAfterDischarge(date: string, today = new Date()): number {
  const d = new Date(`${date}T00:00:00+05:30`);
  return Math.max(0, Math.floor((today.getTime() - d.getTime()) / 86_400_000));
}

export default async function DashboardPage() {
  const staff = await requireStaffPage();
  const [patients, flags] = await Promise.all([listPatients(staff), listOpenFlags(staff)]);
  const red = flags.filter((f) => f.level === "red");
  const amber = flags.filter((f) => f.level === "amber");

  return (
    <main>
      <h1 className="text-2xl font-bold">Ward dashboard</h1>
      <p className="mt-1 text-sm text-muted">Red cases first. A red case not marked Called in 2 hours escalates.</p>

      <section aria-labelledby="flags-h" className="mt-6">
        <h2 id="flags-h" className="sr-only">
          Open flags
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Red, open" value={red.length} tone="text-red-flag" />
          <Stat label="Amber, open" value={amber.length} tone="text-amber-flag" />
          <Stat label="Patients at home" value={patients.length} tone="text-ink" />
        </div>
        {flags.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-line bg-white p-6 text-center text-muted">
            No open flags. Red and amber check-ins will appear here, red first.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="patients-h" className="mt-8">
        <h2 id="patients-h" className="text-lg font-semibold">
          Patients
        </h2>
        {patients.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-line bg-white p-6 text-center text-muted">
            No patients yet. Add a discharge plan from Intake.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-line bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-paper text-xs tracking-wide text-muted uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">Patient</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Procedure</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Language</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Discharged</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                  <th scope="col" className="px-4 py-3 font-semibold">Phone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/confirm/${p.id}`} className="hover:text-brand hover:underline">
                        {p.display_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{p.procedure === "c-section" ? "C-section" : p.procedure}</td>
                    <td className="px-4 py-3">{LANGUAGE_LABEL[p.language]}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {p.discharge_date} <span className="text-muted">(day {dayAfterDischarge(p.discharge_date)})</span>
                    </td>
                    <td className="px-4 py-3">{STATUS_LABEL[p.status]}</td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">{maskPhone(p.phone_e164)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-3xl font-bold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}
