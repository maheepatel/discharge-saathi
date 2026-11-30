import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { labels } from "@/lib/agent/messages";
import { doseCode } from "@/lib/text/dose-code";

// The approved plan as one tidy WhatsApp message: a monospace medicine table
// (columns line up on every phone), then warning signs, follow-up, 108.
// Built from the APPROVED fields only, by code, never by the model.

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));

export function planMessage(fields: PlanFields, lang: Language, hospital: string): string {
  const L = labels(lang);
  const lines: string[] = [`*${hospital}* 🏥`];

  if (fields.medicines.length) {
    const [h1, h2, h3, h4] = L.table;
    const rows = fields.medicines.slice(0, 10).map((m) => {
      const code = doseCode(m.frequency).code ?? "?";
      return `${pad(m.name, 14)} ${pad(m.dose ?? "-", 7)} ${pad(code, 7)} ${m.days ?? "-"}`;
    });
    // Header in the family's language above; the table itself stays Latin so it aligns.
    lines.push("", `*${L.medicines}*`, `_${h1} · ${h2} · ${h3} · ${h4}_`, "```", ...rows, "```");
  }
  if (fields.warningSigns.length) {
    lines.push("", `*${L.warn}*`, ...fields.warningSigns.slice(0, 6).map((w) => `• ${w}`));
  }
  if (fields.followUpDate || fields.followUpWith) {
    lines.push("", `*${L.follow}*`, [fields.followUpDate, fields.followUpWith].filter(Boolean).join(" · "));
  }
  lines.push("", L.emergency);
  return lines.join("\n").slice(0, 4000);
}
