"use client";

import { Icon } from "@/app/components/icons";
import { Button, Chip } from "@/app/components/ui";
import type { Score } from "@/lib/nursing/scores";
import { templateById } from "@/lib/nursing/templates";

// A saved nurse report: compact card and a printable one-page sheet.

export type SavedReport = {
  id: string;
  templateId: string;
  patientType: string | null;
  author: string | null;
  rawText: string;
  fields: Record<string, string>;
  scores: Score[];
  warnings: string[];
  createdAt: string;
};

export const when = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type PrintPatient = { name: string; shortId: string; diagnosis?: string; allergies?: string[]; conditions?: string[]; diet?: string[] };

/**
 * One report on one A4 sheet, laid out like a ward nursing form: hospital and
 * form title, patient particulars box, date and time, sections side by side
 * as label/value grids, code-worked scores, alerts, then signature lines.
 */
export function printReport(r: SavedReport, patient: PrintPatient, hospitalName: string, draft = false) {
  const t = templateById(r.templateId);
  if (!t) return;
  const sections = t.sections
    .map((s) => {
      const rows = s.fields
        .map((f) => `<tr><td class=k>${esc(f.label)}${f.unit && f.key !== "temp" ? ` <span class=u>(${esc(f.unit)})</span>` : ""}</td><td class=v>${r.fields[f.key] ? esc(r.fields[f.key]!) : ""}</td></tr>`)
        .join("");
      return `<div class=sec><div class=st>${esc(s.title)}</div><table>${rows}</table></div>`;
    })
    .join("");
  const scores = r.scores.length ? `<div class=sec style="grid-column:1/-1"><div class=st>Scores (calculated from the values above)</div><table>${r.scores.map((s) => `<tr><td class=k>${esc(s.label)}</td><td class=v><b>${esc(s.value)}</b>${s.note ? ` · ${esc(s.note)}` : ""}</td></tr>`).join("")}</table></div>` : "";
  const warn = r.warnings.length ? `<div class=w><b>Needs attention:</b> ${r.warnings.map(esc).join(" · ")}</div>` : "";
  const d = new Date(r.createdAt);
  const date = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(d);
  const cell = (k: string, v: string) => `<td><span class=l>${k}</span><br><b>${esc(v || "-")}</b></td>`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.title)} · ${esc(patient.name)}</title><style>
@page{size:A4;margin:12mm}body{font:11.5px/1.4 system-ui,sans-serif;margin:0;color:#111}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px}h1{font-size:17px;margin:0}
h2{font-size:12.5px;margin:3px 0 0;text-transform:uppercase;letter-spacing:.05em}.dr{color:#b45309}
table{border-collapse:collapse;width:100%}td{border:1px solid #9a9a9a;padding:3px 6px;vertical-align:top}
.id{margin-top:8px}.id td{width:25%}.l{color:#555;font-size:9.5px;text-transform:uppercase;letter-spacing:.03em}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.sec{break-inside:avoid}
.st{background:#e9efee;border:1px solid #9a9a9a;border-bottom:0;padding:3px 6px;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.04em}
.k{width:48%;color:#333}.v{font-weight:600}.u{color:#777;font-weight:400}
.w{margin-top:8px;padding:6px 8px;border:2px solid #b91c1c;color:#7f1d1d}.raw{margin-top:8px;padding:6px 8px;border:1px dashed #999;font-size:10px;color:#444}
.sig{margin-top:26px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.sig div{border-top:1px solid #111;padding-top:3px;font-size:10px;color:#333}
</style></head><body>
<div class=hd><div><h1>${esc(hospitalName)}</h1><h2>${esc(t.title)}${draft ? ' <span class=dr>· draft, not approved</span>' : ""}</h2></div><div style="text-align:right">Date: <b>${esc(date)}</b> &nbsp; Time: <b>${esc(time)}</b></div></div>
<table class=id><tr>${cell("Patient name", patient.name)}${cell("Patient ID", patient.shortId)}${cell("Diagnosis / procedure", patient.diagnosis ?? "")}${cell("Allergies", patient.allergies?.join(", ") || "Not recorded")}</tr>
${patient.conditions || patient.diet ? `<tr>${cell("Long-term illnesses", patient.conditions?.join(", ") || "None recorded")}${cell("Diet", patient.diet?.join(", ") || "Not recorded")}<td colspan=2></td></tr>` : ""}</table>
${warn}<div class=grid>${sections}${scores}</div>
<div class=raw><b>Nurse's dictation (as spoken):</b> ${esc(r.rawText || "-")}</div>
<div class=sig><div>Nurse: ${esc(r.author ?? "")} · signature</div><div>Checked by (sister in charge / doctor)</div><div>Date and time</div></div>
<script>window.onload=()=>{window.print()}</script></body></html>`;
  const w = window.open("", "_blank", "width=860,height=1000");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export function ReportCard({ r, patient, hospitalName }: { r: SavedReport; patient: PrintPatient; hospitalName: string }) {
  const t = templateById(r.templateId);
  const shown = t ? t.sections.flatMap((s) => s.fields).filter((f) => r.fields[f.key]).slice(0, 8) : [];
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{t?.title ?? r.templateId}</span>
        {r.scores.map((s) => (
          <Chip key={s.label} tone={s.tone === "neutral" ? "neutral" : s.tone}>
            {s.label}: {s.value}
          </Chip>
        ))}
        <span className="ml-auto text-xs text-muted">
          {when(r.createdAt)} · {r.author ?? "staff"}
        </span>
      </div>
      {r.warnings.length ? <p className="mt-2 text-sm font-semibold text-red-flag">{r.warnings.join(" · ")}</p> : null}
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {shown.map((f) => (
          <div key={f.key} className="flex gap-2">
            <dt className="shrink-0 text-muted">{f.label}:</dt>
            <dd className="min-w-0 truncate">
              {r.fields[f.key]} {f.kind === "number" && f.unit && f.key !== "temp" ? <span className="text-muted">{f.unit}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <Button kind="secondary" className="mt-3" onClick={() => printReport(r, patient, hospitalName)}>
        <Icon.File size={16} /> Print
      </Button>
    </div>
  );
}
