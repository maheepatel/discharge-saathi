import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/app/components/icons";
import { Banner, Card, Chip, PageHeader, Stepper, cx } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { getLatestPlan } from "@/lib/db/plans";
import { maskPhone } from "@/lib/text/normalize";

export const metadata = { title: "Review draft" };

const LANGUAGE = { "hi-IN": "Hindi", "ta-IN": "Tamil" } as const;

// Review screen: each part of the plan as its own card, next to the original.
// Editing and Approve come in build step B1 (Part B).
export default async function ConfirmPage({ params }: { params: Promise<{ patientId: string }> }) {
  const staff = await requireStaffPage();
  const { patientId } = await params;
  const draft = await getLatestPlan(staff, patientId);
  if (!draft) notFound();
  const { patient, fields, rawText } = draft;
  const unsure = new Set(fields.uncertain);
  const checkAll = unsure.has("all");
  const flagged = (key: string) => checkAll || [...unsure].some((u) => u === key || u.startsWith(`${key}.`));

  return (
    <main className="space-y-6">
      <Stepper steps={["Patient", "Plan", "Review", "Approve"]} current={2} />
      <PageHeader
        eyebrow="Review draft"
        title={patient.display_name}
        meta={
          <>
            <Chip tone="neutral" icon={<Icon.Globe size={14} />}>
              {LANGUAGE[patient.language]}
            </Chip>
            <Chip tone="neutral" icon={<Icon.Phone size={14} />}>
              {maskPhone(patient.phone_e164)}
            </Chip>
            <Chip tone="neutral" icon={<Icon.Calendar size={14} />}>
              Discharged {patient.discharge_date}
            </Chip>
            {draft.approved ? <Chip tone="green">Approved</Chip> : <Chip tone="amber">Not sent to family</Chip>}
          </>
        }
      />

      {fields.medicines.length === 0 ? (
        <Banner tone="red" title="Nothing could be read automatically">
          Fill the plan from the original before approving.
        </Banner>
      ) : checkAll ? (
        <Banner tone="amber" title="Check every field against the original">
          Fields marked “Check” need a closer look.
        </Banner>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-4">
          <FieldCard icon={<Icon.Pill />} title="Medicines" count={fields.medicines.length} flagged={flagged("medicines")}>
            {fields.medicines.length ? (
              <ul className="divide-y divide-line">
                {fields.medicines.map((m, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2 py-2.5 first:pt-0 last:pb-0">
                    <span className="mr-auto font-semibold">{m.name}</span>
                    <Pill label="Dose" value={m.dose} />
                    <Pill label="When" value={m.frequency} />
                    <Pill label="Days" value={m.days ? String(m.days) : null} />
                  </li>
                ))}
              </ul>
            ) : (
              <Missing />
            )}
          </FieldCard>

          <div className="grid gap-4 sm:grid-cols-2">
            <FieldCard icon={<Icon.Bandage />} title="Wound care" flagged={flagged("woundCare")}>
              <Bullets items={fields.woundCare} />
            </FieldCard>
            <FieldCard icon={<Icon.Alert />} title="Warning signs" flagged={flagged("warningSigns")} tone="red">
              <Bullets items={fields.warningSigns} />
            </FieldCard>
            <FieldCard icon={<Icon.Activity />} title="Activity & diet" flagged={flagged("activity")}>
              <Bullets items={fields.activity} />
            </FieldCard>
            <FieldCard icon={<Icon.Calendar />} title="Follow-up" flagged={flagged("followUpDate")}>
              {fields.followUpDate || fields.followUpWith ? (
                <div>
                  {fields.followUpDate ? <p className="text-lg font-bold tabular-nums">{fields.followUpDate}</p> : null}
                  {fields.followUpWith ? <p className="text-sm text-muted">{fields.followUpWith}</p> : null}
                </div>
              ) : (
                <Missing />
              )}
            </FieldCard>
          </div>

          {fields.notes ? (
            <FieldCard icon={<Icon.Note />} title="Notes">
              <p className="text-sm">{fields.notes}</p>
            </FieldCard>
          ) : null}
        </div>

        <Card className="h-fit p-5 lg:sticky lg:top-24">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-muted">
            <Icon.File size={18} /> Original
          </h2>
          <p className="mt-3 max-h-[70vh] overflow-auto text-sm leading-relaxed whitespace-pre-wrap">
            {rawText ?? "(uploaded document)"}
          </p>
        </Card>
      </div>
    </main>
  );
}

function FieldCard({
  icon,
  title,
  count,
  flagged,
  tone,
  children,
}: {
  icon: ReactNode;
  title: string;
  count?: number;
  flagged?: boolean;
  tone?: "red";
  children: ReactNode;
}) {
  return (
    <Card className={cx("p-4", flagged && "ring-2 ring-amber-flag/40")}>
      <div className="mb-3 flex items-center gap-2">
        <span
          className={cx(
            "grid size-8 place-items-center rounded-lg",
            tone === "red" ? "bg-red-50 text-red-flag" : "bg-teal-50 text-brand",
          )}
        >
          {icon}
        </span>
        <h2 className="font-semibold">{title}</h2>
        {count !== undefined ? <span className="text-sm text-muted tabular-nums">{count}</span> : null}
        {flagged ? (
          <span className="ml-auto">
            <Chip tone="amber">Check</Chip>
          </span>
        ) : null}
      </div>
      {children}
    </Card>
  );
}

function Pill({ label, value }: { label: string; value: string | null }) {
  return (
    <span
      className={cx(
        "inline-flex items-baseline gap-1 rounded-lg px-2 py-1 text-xs",
        value ? "bg-paper" : "bg-amber-50 text-amber-flag",
      )}
    >
      <span className="text-muted">{label}</span>
      <span className="font-semibold">{value ?? "?"}</span>
    </span>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (!items.length) return <Missing />;
  return (
    <ul className="space-y-1.5 text-sm">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted/60" aria-hidden />
          {x}
        </li>
      ))}
    </ul>
  );
}

function Missing() {
  return <p className="text-sm text-muted italic">Not in the original</p>;
}
