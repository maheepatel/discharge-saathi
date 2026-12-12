import { PageHeader } from "@/app/components/ui";
import { requireStaffPage } from "@/lib/auth/guard";
import { features } from "@/lib/config/env";
import { getHospital } from "@/lib/db/hospital";
import { approvedFieldsByPatient, listPatients } from "@/lib/db/queries";
import { listNurseReports } from "@/lib/nursing/store";
import { conditionLabel } from "@/lib/text/condition";
import { guessPatientType, patientShortId as shortId } from "@/lib/nursing/templates";
import { NurseStudio, type StudioPatient } from "./nurse-studio";

// Nurse visits: every kind of nursing report by dictation (OPD slip to ICU
// flow sheet). Draft -> nurse checks -> approve -> saved on the patient page.

export const metadata = { title: "Nurse visits" };

export default async function NursingPage({ searchParams }: { searchParams: Promise<{ patient?: string }> }) {
  const staff = await requireStaffPage();
  const { patient } = await searchParams;
  const [patients, hospital, recent] = await Promise.all([listPatients(staff), getHospital(staff), listNurseReports(staff, { limit: 20 })]);
  const fields = await approvedFieldsByPatient(staff, patients.map((p) => p.id));
  const list: StudioPatient[] = patients.map((p) => {
    const f = fields.get(p.id);
    const condition = conditionLabel(p.procedure, f ?? null);
    return {
      id: p.id,
      name: p.display_name,
      shortId: shortId(p.id),
      detail: `${condition}${p.status === "draft" ? " · in hospital" : ""}`,
      guess: guessPatientType(`${p.procedure} ${condition}`, f?.conditions ?? []),
      allergies: f?.allergies ?? [],
      conditions: f?.conditions ?? [],
      diet: f?.diet ?? [],
    };
  });
  return (
    <main className="space-y-5">
      <PageHeader eyebrow={hospital.name} title="Nurse visits" meta={<span>Choose the patient and the report format, dictate, check the draft, approve. 31 formats from OPD slips to ICU flow sheets.</span>} />
      <NurseStudio
        patients={list}
        wispr={features.wisprStt}
        hospitalName={hospital.name}
        preselect={patient ?? null}
        recent={recent.map((r) => ({ id: r.id, patientId: r.patient_id, templateId: r.template_id, patientType: r.patient_type, author: r.author_name, rawText: r.raw_text, fields: r.fields, scores: r.scores, warnings: r.warnings, createdAt: r.created_at }))}
      />
    </main>
  );
}
