import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/auth/guard";
import { getLatestPlan } from "@/lib/db/plans";
import { maskPhone } from "@/lib/text/normalize";

export const metadata = { title: "Review draft" };

// Read-only review: fields next to the original. Editing and Approve come in
// build step 4.
export default async function ConfirmPage({ params }: { params: Promise<{ patientId: string }> }) {
  const staff = await requireStaffPage();
  const { patientId } = await params;
  const draft = await getLatestPlan(staff, patientId);
  if (!draft) notFound();
  const { patient, fields, rawText } = draft;
  const unsure = new Set(fields.uncertain);
  const allUnsure = unsure.has("all");

  return (
    <main>
      <h1 className="text-2xl font-bold">Review: {patient.display_name}</h1>
      <p className="mt-1 text-sm text-muted">
        {patient.language === "hi-IN" ? "Hindi" : "Tamil"} · {maskPhone(patient.phone_e164)} · discharged{" "}
        {patient.discharge_date} · {draft.approved ? "Approved" : "Not approved: nothing has been sent"}
      </p>
      {allUnsure || fields.medicines.length === 0 ? (
        <p className="mt-4 rounded-lg border border-amber-flag/30 bg-amber-50 p-3 text-sm text-amber-flag">
          {fields.medicines.length === 0
            ? "No fields could be read automatically. Fill the plan from the original before approving."
            : "Every field needs checking against the original."}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="fields-h" className="rounded-lg border border-line bg-white p-5">
          <h2 id="fields-h" className="font-semibold">
            Extracted plan
          </h2>
          <dl className="mt-4 space-y-4 text-sm">
            <Row label="Procedure" flagged={unsure.has("procedure")}>
              {fields.procedure === "c-section" ? "C-section" : "Other"}
            </Row>
            <Row label="Medicines" flagged={[...unsure].some((u) => u.startsWith("medicines"))}>
              {fields.medicines.length ? (
                <ul className="space-y-1">
                  {fields.medicines.map((m, i) => (
                    <li key={i}>
                      <span className="font-medium">{m.name}</span>
                      {[m.dose, m.frequency, m.days ? `${m.days} days` : null].filter(Boolean).length
                        ? ` · ${[m.dose, m.frequency, m.days ? `${m.days} days` : null].filter(Boolean).join(" · ")}`
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty />
              )}
            </Row>
            <Row label="Wound care" flagged={unsure.has("woundCare")}>
              <List items={fields.woundCare} />
            </Row>
            <Row label="Warning signs" flagged={unsure.has("warningSigns")}>
              <List items={fields.warningSigns} />
            </Row>
            <Row label="Activity" flagged={unsure.has("activity")}>
              <List items={fields.activity} />
            </Row>
            <Row label="Follow-up" flagged={unsure.has("followUpDate")}>
              {fields.followUpDate || fields.followUpWith ? (
                [fields.followUpDate, fields.followUpWith].filter(Boolean).join(" · ")
              ) : (
                <Empty />
              )}
            </Row>
            {fields.notes ? <Row label="Notes">{fields.notes}</Row> : null}
          </dl>
        </section>
        <section aria-labelledby="orig-h" className="rounded-lg border border-line bg-white p-5">
          <h2 id="orig-h" className="font-semibold">
            Original
          </h2>
          <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap">{rawText ?? "(uploaded document)"}</p>
        </section>
      </div>
    </main>
  );
}

function Row({ label, flagged, children }: { label: string; flagged?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">
        {label}
        {flagged ? <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 normal-case text-amber-flag">check</span> : null}
      </dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function List({ items }: { items: string[] }) {
  if (!items.length) return <Empty />;
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

function Empty() {
  return <span className="text-muted">Not found in the original</span>;
}
