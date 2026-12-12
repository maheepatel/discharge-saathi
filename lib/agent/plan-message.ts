import type { PlanFields } from "@/lib/ai/schemas";
import type { Language } from "@/lib/config/constants";
import { medicineChart } from "@/lib/text/medicine-chart";

// The approved plan as one WhatsApp message, sent right after the spoken
// summary, in the medicine-list format (lib/text/medicine-chart.ts): each
// medicine with the amount against morning / afternoon / night, food, and the
// last date; then warning signs, next visit, 108. Approved fields only, by code.
export function planMessage(
  fields: PlanFields,
  lang: Language,
  hospital: string,
  dischargeIso: string | null = fields.dischargeDate,
  translated?: { warnings?: string[] },
): string {
  return medicineChart(fields, lang, hospital, dischargeIso, translated);
}
