"use client";

import { Icon } from "@/app/components/icons";
import { Button, cx } from "@/app/components/ui";
import type { Flowsheet } from "@/lib/nursing/flowsheet";

// Ward observation chart (TPR-chart layout): parameters down the side, dates
// and visit times across the top, nurse initials at the foot. Scrolls sideways
// on screen; prints on landscape A4; exports a CSV that opens in Excel.

export type ChartPatient = { name: string; shortId: string; diagnosis: string; discharged: string; allergies: string[]; conditions: string[]; diet: string[] };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const arrow = (f: "high" | "low" | null) => (f === "high" ? " ▲" : f === "low" ? " ▼" : "");
const initials = (n: string) =>
  n === "you" ? "you" : n.replace(/\(.*?\)/g, "").replace(/^(dr|sister|sr|mr|ms|mrs)\.?\s+/i, "").split(/\s+/).filter(Boolean).map((w) => w[0]!.toUpperCase()).join("").slice(0, 3);

export function FlowsheetView({ sheet, patient, hospitalName }: { sheet: Flowsheet; patient: ChartPatient; hospitalName: string }) {
  if (!sheet.columns.length) return null;
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">
          <span className="font-bold text-red-flag">▲</span> high · <span className="font-bold text-blue-700">▼</span> low · scroll sideways for more days →
        </span>
        <span className="ml-auto flex gap-2">
          <Button kind="secondary" onClick={() => downloadCsv(sheet, patient)}>
            <Icon.Sheet size={16} /> Excel (CSV)
          </Button>
          <Button kind="secondary" onClick={() => printFlowsheet(sheet, patient, hospitalName)}>
            <Icon.File size={16} /> Print chart
          </Button>
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="min-w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="bg-paper">
              <th className="sticky left-0 z-10 w-48 min-w-48 border-r border-b border-line bg-paper px-3 py-2 text-left text-xs font-semibold text-muted uppercase">Date</th>
              {sheet.dates.map((d) => (
                <th key={d.date} colSpan={d.span} className="border-b border-l border-line px-2 py-2 text-center text-xs font-bold whitespace-nowrap">{d.label}</th>
              ))}
            </tr>
            <tr className="bg-paper/60">
              <th className="sticky left-0 z-10 border-r border-b border-line bg-paper px-3 py-1.5 text-left text-xs font-semibold text-muted uppercase">Time · format</th>
              {sheet.columns.map((c) => (
                <th key={c.id} className="min-w-24 border-b border-l border-line px-2 py-1.5 text-center align-top font-normal">
                  <span className="block font-mono text-xs font-bold">{c.time}</span>
                  <span className="block max-w-28 truncate text-[11px] text-muted" title={c.format}>{c.format}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.groups.map((g) => (
              <Group key={g.title} title={g.title} cols={sheet.columns.length} rows={g.rows} />
            ))}
            <tr className="bg-paper/40">
              <td className="sticky left-0 z-10 border-r border-t border-line bg-paper px-3 py-1.5 text-xs font-semibold text-muted">Nurse</td>
              {sheet.columns.map((c) => (
                <td key={c.id} className="border-t border-l border-line px-2 py-1.5 text-center text-xs text-muted" title={c.author}>{initials(c.author)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Group({ title, cols, rows }: { title: string; cols: number; rows: Flowsheet["groups"][number]["rows"] }) {
  return (
    <>
      <tr>
        <td colSpan={cols + 1} className="border-t border-line bg-teal-50/70 px-3 py-1 text-[11px] font-bold tracking-wide text-brand uppercase">{title}</td>
      </tr>
      {rows.map((r) => (
        <tr key={r.key} className="hover:bg-paper/50">
          <th scope="row" className="sticky left-0 z-10 border-r border-t border-line bg-white px-3 py-1.5 text-left font-medium">
            {r.label} {r.unit ? <span className="text-xs font-normal text-muted">{r.unit}</span> : null}
          </th>
          {r.cells.map((c, i) => (
            <td
              key={i}
              className={cx(
                "border-t border-l border-line px-2 py-1.5 text-center whitespace-nowrap",
                c?.flag === "high" && "bg-red-50 font-bold text-red-flag",
                c?.flag === "low" && "bg-blue-50 font-bold text-blue-700",
                !c && "text-line",
              )}
            >
              {c ? `${c.value}${arrow(c.flag)}` : "·"}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function headerBlock(p: ChartPatient, hospitalName: string, title: string) {
  const cell = (k: string, v: string) => `<td><span class=k>${k}</span><br><b>${esc(v || "-")}</b></td>`;
  return `<div class=hd><div><h1>${esc(hospitalName)}</h1><h2>${esc(title)}</h2></div><div class=pr>Printed ${esc(new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date()))}</div></div>
<table class=id><tr>${cell("Patient name", p.name)}${cell("Patient ID", p.shortId)}${cell("Diagnosis / procedure", p.diagnosis)}${cell("Discharged", p.discharged)}</tr>
<tr>${cell("Allergies", p.allergies.join(", ") || "Not recorded")}${cell("Long-term illnesses", p.conditions.join(", ") || "None recorded")}${cell("Diet", p.diet.join(", ") || "Not recorded")}<td></td></tr></table>`;
}

export const PRINT_CSS = `@page{size:A4 landscape;margin:10mm}body{font:11px/1.35 system-ui,sans-serif;color:#111;margin:0}
h1{font-size:16px;margin:0}h2{font-size:12px;margin:2px 0 0;font-weight:600;color:#333;text-transform:uppercase;letter-spacing:.04em}
.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:6px}.pr{color:#555}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:3px 5px}.id td{width:25%;vertical-align:top}.k{color:#555;font-size:10px;text-transform:uppercase}
.fs{margin-top:8px}.fs th{background:#f1f1f1}.fs .p{text-align:left;width:150px;white-space:nowrap}.fs td{text-align:center;white-space:nowrap}
.g td{background:#e6f2f1;text-align:left;font-weight:700;font-size:10px;text-transform:uppercase;letter-spacing:.04em}
.h{color:#b91c1c;font-weight:700}.l{color:#1d4ed8;font-weight:700}.lg{margin-top:6px;color:#555}
.sig{margin-top:22px;display:flex;justify-content:space-between}thead{display:table-header-group}tr{page-break-inside:avoid}`;

function printFlowsheet(sheet: Flowsheet, p: ChartPatient, hospitalName: string) {
  // Up to 14 visits per page width; longer charts continue on the next page with the same header rows.
  const chunk = 14;
  const pages: string[] = [];
  for (let start = 0; start < sheet.columns.length; start += chunk) {
    const cols = sheet.columns.slice(start, start + chunk);
    const idx = cols.map((_, i) => start + i);
    const dates: { label: string; span: number }[] = [];
    for (const c of cols) {
      const last = dates.at(-1);
      if (last && last.label === c.dateLabel) last.span++;
      else dates.push({ label: c.dateLabel, span: 1 });
    }
    const body = sheet.groups
      .map(
        (g) =>
          `<tr class=g><td colspan=${cols.length + 1}>${esc(g.title)}</td></tr>` +
          g.rows
            .map(
              (r) =>
                `<tr><th class=p>${esc(r.label)}${r.unit ? ` <small>(${esc(r.unit)})</small>` : ""}</th>${idx
                  .map((i) => {
                    const c = r.cells[i];
                    return `<td${c?.flag ? ` class=${c.flag === "high" ? "h" : "l"}` : ""}>${c ? esc(c.value) + arrow(c.flag) : ""}</td>`;
                  })
                  .join("")}</tr>`,
            )
            .join(""),
      )
      .join("");
    pages.push(`<table class=fs><thead><tr><th class=p>Date</th>${dates.map((d) => `<th colspan=${d.span}>${esc(d.label)}</th>`).join("")}</tr>
<tr><th class=p>Time</th>${cols.map((c) => `<th>${esc(c.time)}</th>`).join("")}</tr></thead><tbody>${body}
<tr><th class=p>Nurse (initials)</th>${cols.map((c) => `<td>${esc(initials(c.author))}</td>`).join("")}</tr></tbody></table>`);
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Observation chart · ${esc(p.name)}</title><style>${PRINT_CSS}</style></head><body>
${headerBlock(p, hospitalName, "Nursing observation chart (TPR and flowsheet)")}
${pages.join('<div style="page-break-after:always"></div>')}
<p class=lg>▲ above normal · ▼ below normal · blank = not recorded at that visit. Scores are calculated by the software from the recorded values; clinical judgement decides care.</p>
<div class=sig><span>Charge nurse: ____________________</span><span>Doctor reviewed: ____________________</span><span>Date / time: ______________</span></div>
<script>window.onload=()=>{window.print()}</script></body></html>`;
  const w = window.open("", "_blank", "width=1200,height=850");
  if (!w) return;
  w.document.write(html);
  w.document.close();
}

function downloadCsv(sheet: Flowsheet, p: ChartPatient) {
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    [q("Patient"), q(p.name), q("ID"), q(p.shortId), q("Diagnosis"), q(p.diagnosis)].join(","),
    "",
    [q("Parameter"), ...sheet.columns.map((c) => q(c.date))].join(","),
    [q("Time"), ...sheet.columns.map((c) => q(c.time))].join(","),
    [q("Format"), ...sheet.columns.map((c) => q(c.format))].join(","),
    ...sheet.groups.flatMap((g) => [q(g.title.toUpperCase()), ...g.rows.map((r) => [q(`${r.label}${r.unit ? ` (${r.unit})` : ""}`), ...r.cells.map((c) => q(c ? c.value : ""))].join(","))]),
    [q("Nurse"), ...sheet.columns.map((c) => q(c.author))].join(","),
  ];
  // BOM so Excel opens UTF-8 (°, ▲) correctly.
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `observation-chart-${p.shortId}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
