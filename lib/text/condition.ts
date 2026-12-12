import type { PlanFields } from "@/lib/ai/schemas";

/** Short "what is this patient here for" label: the diagnosis the plan starts with, else the procedure. */
export function conditionLabel(procedure: string, fields: PlanFields | null | undefined): string {
  const first = fields?.notes?.split(/[.;\n]|,\s/)[0]?.trim();
  if (first && first.length >= 3 && !/possible instruction text/i.test(first)) return first.length > 42 ? `${first.slice(0, 40)}…` : first;
  return procedure === "c-section" ? "C-section" : procedure === "other" ? "General" : procedure;
}

export function dayAfterDischarge(date: string, now: number): number {
  const d = Date.parse(`${date}T00:00:00+05:30`);
  return Math.max(0, Math.floor((now - d) / 86_400_000));
}
