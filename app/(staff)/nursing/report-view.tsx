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

export function printReport(r: SavedReport, patient: { name: string; shortId: string }, hospitalName: string, draft = false) {
  const t = templateById(r.templateId);
  if (!t) return;
  const sections = t.sections
    .map((s) => {
      const rows = s.fields.map((f) => `<tr><td class=k>${esc(f.label)}${f.unit ? ` <span class=u>(${esc(f.unit)})</span>` : ""}</td><td>${r.fields[f.key] ? esc(r.fields[f.key]!) : '<span class=m>-</span>'}</td></tr>`).join("");
      return `<h3>${esc(s.title)}</h3><table>${rows}</table>`;
    })
    .join("");
  const scores = r.scores.length ? `<h3>Scores (worked out by code)</h3><table>${r.scores.map((s) => `<tr><td class=k>${esc(s.label)}</td><td><b>${esc(s.value)}</b>${s.note ? ` · ${esc(s.note)}` : ""}</td></tr>`).join("")}</table>` : "";
  const warn = r.warnings.length ? `<div class=w><b>Needs attention:</b><ul>${r.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>` : "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.title)}</title><style>
body{font:13px/1.45 system-ui,sans-serif;margin:28px;color:#111}h1{font-size:18px;margin:0}h2{font-size:14px;margin:2px 0 10px;color:#333;font-weight:600}
h3{font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin:14px 0 4px;color:#444}table{border-collapse:collapse;width:100%}td{border:1px solid #ccc;padding:3px 8px;vertical-align:top}
.k{width:38%;color:#333}.u,.m{color:#888}.hd{display:flex;justify-content:space-between;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:6px}
.w{margin-top:12px;padding:8px 10px;border:2px solid #b91c1c;color:#7f1d1d}.raw{margin-top:16px;padding:8px;border:1px dashed #aaa;font-size:11px;color:#444}
.sig{margin-top:36px;display:flex;justify-content:space-between}.dr{color:#b45309;font-weight:700}
</style></head><body><div class=hd><div><h1>${esc(hospitalName)}</h1><h2>${esc(t.title)}${draft ? ' <span class=dr>(DRAFT, not approved)</span>' : ""}</h2></div>
<div style="text-align:right">Patient: <b>${esc(patient.name)}</b><br>ID: ${esc(patient.shortId)}<br>${esc(when(r.createdAt))}</div></div>
${warn}${sections}${scores}
<div class=raw><b>Dictated words (as spoken):</b><br>${esc(r.rawText || "-")}</div>
<div class=sig><span>Nurse: ${esc(r.author ?? "")} &nbsp; Sign: ____________</span><span>Checked by: ____________________</span></div>
<script>window.onload=()=>{window.print()}</script></body></html>`;
  const w = window.open("", "_blank", "width=820,height=950");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

export function ReportCard({ r, patient, hospitalName }: { r: SavedReport; patient: { name: string; shortId: string }; hospitalName: string }) {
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
