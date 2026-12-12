import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { labels } from "@/lib/agent/messages";
import { familyAmount, familyExtras, familyTimeGrid, timeLegend } from "@/lib/text/patient-dose";

// The approved plan as one neat WhatsApp message, sent right after the spoken
// summary. Made for families who read little: each medicine is a small card
// with HOW MANY (1 tablet, never "500 mg") and a tick grid for WHEN
// (🌅 ✅  ☀️ ➖  🌙 ✅), then warning signs, follow-up and 108.
// Built from the APPROVED fields only, by code, never by the model. The
// strength stays on the printed report for the chemist.

const RULE = "━━━━━━━━━━━━━━";
/** 2026-12-16 → 16-12-2026, the way Indian families read dates. */
const indianDate = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split("-").reverse().join("-") : iso);

export function planMessage(fields: PlanFields, lang: Language, hospital: string): string {
  const L = labels(lang);
  const lines: string[] = [`*${hospital}* 🏥`];

  if (fields.medicines.length) {
    lines.push(RULE, `*${L.medicines}*`, `_${timeLegend(lang)}_`, RULE);
    fields.medicines.slice(0, 10).forEach((m, i) => {
      lines.push(`*${i + 1}. ${m.name}* — ${familyAmount(m, lang)}`);
      const grid = familyTimeGrid(m);
      if (grid) lines.push(grid);
      const extras = familyExtras(m, lang);
      if (extras) lines.push(extras);
      lines.push(RULE);
    });
  }
  if (fields.warningSigns.length) {
    lines.push("", `*${L.warn}*`, ...fields.warningSigns.slice(0, 6).map((w) => `🔴 ${w}`));
  }
  if (fields.followUpDate || fields.followUpWith) {
    lines.push("", `*${L.follow}*`, [indianDate(fields.followUpDate), fields.followUpWith].filter(Boolean).join(" · "));
  }
  lines.push("", L.emergency);
  return lines.join("\n").slice(0, 4000);
}
