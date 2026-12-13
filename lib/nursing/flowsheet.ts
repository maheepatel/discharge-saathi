import type { Score } from "@/lib/nursing/scores";
import { TEMPLATES, type Field } from "@/lib/nursing/templates";

// The day-by-day nursing flowsheet (doctor feedback, Dec 2026), laid out like a
// ward TPR / observation chart: parameters run down the side in the standard
// order (vitals, then fluids, labs, risk scores, assessments) and each visit is
// a column under its date, so anyone can read a number across the days.
// Pure: built from saved reports, unit-tested.

export type FlowReport = { id: string; templateId: string; author: string | null; fields: Record<string, string>; scores: Score[]; warnings: string[]; createdAt: string };
export type FlowColumn = { id: string; date: string; dateLabel: string; time: string; format: string; author: string; warnings: number };
export type FlowCell = { value: string; flag: "high" | "low" | null } | null;
export type FlowRow = { key: string; label: string; unit: string; cells: FlowCell[] };
export type FlowGroup = { title: string; rows: FlowRow[] };
export type Flowsheet = { columns: FlowColumn[]; dates: { date: string; label: string; span: number }[]; groups: FlowGroup[] };

// Standard TPR-chart order first; anything else follows in template order.
const GROUPS: { title: string; keys: string[] }[] = [
  { title: "Vital signs", keys: ["temp", "pulse", "hr", "rr", "bp", "spo2", "o2", "fio2", "avpu", "gcs", "pain", "grbs", "weight", "fhr"] },
  { title: "Intake and output", keys: ["in_oral", "in_iv", "in_rt", "urine", "out_drain", "out_vomit", "out_stool", "output", "balance", "flatus", "wet"] },
  { title: "Blood tests", keys: ["platelets", "hct", "lactate", "ph", "po2", "pco2"] },
];

const BY_KEY = new Map<string, Field>();
for (const t of TEMPLATES) for (const s of t.sections) for (const f of s.fields) if (!BY_KEY.has(f.key)) BY_KEY.set(f.key, f);
const TITLE = new Map(TEMPLATES.map((t) => [t.id, t.title]));

const ist = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000);
const dateOf = (iso: string) => ist(iso).toISOString().slice(0, 10);
const timeOf = (iso: string) => ist(iso).toISOString().slice(11, 16);
const dateLabel = (d: string) => new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

// Out-of-range marks (same lines the warnings use); °F when above 45.
function flagOf(key: string, value: string): "high" | "low" | null {
  const n = Number.parseFloat(value);
  if (key === "bp") {
    const m = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(value);
    if (!m) return null;
    const s = Number(m[1]);
    return s >= 180 ? "high" : s < 90 ? "low" : null;
  }
  if (!Number.isFinite(n)) return null;
  switch (key) {
    case "temp": {
      const c = n > 45 ? ((n - 32) * 5) / 9 : n;
      return c >= 38 ? "high" : c < 35.5 ? "low" : null;
    }
    case "pulse":
    case "hr": return n > 100 ? "high" : n < 50 ? "low" : null;
    case "rr": return n > 24 ? "high" : n < 10 ? "low" : null;
    case "spo2": return n < 94 ? "low" : null;
    case "pain": return n >= 7 ? "high" : null;
    case "grbs": return n > 250 ? "high" : n < 70 ? "low" : null;
    case "platelets": return n < 100000 ? "low" : null;
    case "hct": return n > 45 ? "high" : null;
    case "gcs": return n <= 8 ? "low" : null;
    case "fhr": return n > 160 ? "high" : n < 110 ? "low" : null;
    default: return null;
  }
}

/** Long free text stays on the single report, not in the chart grid. */
const isChartable = (f: Field | undefined, v: string) => Boolean(f) && (f!.kind !== "text" || v.length <= 24);

export function buildFlowsheet(reports: FlowReport[]): Flowsheet {
  const sorted = [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const columns: FlowColumn[] = sorted.map((r) => ({
    id: r.id,
    date: dateOf(r.createdAt),
    dateLabel: dateLabel(dateOf(r.createdAt)),
    time: timeOf(r.createdAt),
    format: TITLE.get(r.templateId) ?? r.templateId,
    author: r.author ?? "",
    warnings: r.warnings.length,
  }));
  const dates: Flowsheet["dates"] = [];
  for (const c of columns) {
    const last = dates.at(-1);
    if (last?.date === c.date) last.span++;
    else dates.push({ date: c.date, label: c.dateLabel, span: 1 });
  }

  const used = new Set<string>();
  for (const r of sorted) for (const [k, v] of Object.entries(r.fields)) if (v && isChartable(BY_KEY.get(k), v)) used.add(k);

  const row = (key: string): FlowRow => {
    const f = BY_KEY.get(key);
    return {
      key,
      label: f?.label ?? key,
      unit: key === "temp" ? "" : (f?.unit ?? ""),
      cells: sorted.map((r) => {
        const v = r.fields[key];
        return v && isChartable(f, v) ? { value: v, flag: flagOf(key, v) } : null;
      }),
    };
  };

  const groups: FlowGroup[] = [];
  const placed = new Set<string>();
  for (const g of GROUPS) {
    const rows = g.keys.filter((k) => used.has(k)).map(row);
    rows.forEach((r) => placed.add(r.key));
    if (rows.length) groups.push({ title: g.title, rows });
  }

  // Scores worked out by code (NEWS2, fluid balance, Morse, Braden…).
  const base = (label: string) => label.replace(/\s*\(.*\)\s*$/, "");
  const scoreLabels = [...new Set(sorted.flatMap((r) => r.scores.map((s) => base(s.label))))];
  if (scoreLabels.length) {
    groups.push({
      title: "Scores (worked out by code)",
      rows: scoreLabels.map((label) => ({
        key: `score:${label}`,
        label,
        unit: "",
        cells: sorted.map((r) => {
          const s = r.scores.find((x) => base(x.label) === label);
          return s ? { value: s.value, flag: s.tone === "red" ? "high" : null } : null;
        }),
      })),
    });
  }

  const rest = [...used].filter((k) => !placed.has(k));
  if (rest.length) groups.push({ title: "Assessments", rows: rest.map(row) });
  return { columns, dates, groups };
}
