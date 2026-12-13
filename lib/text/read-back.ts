import type { PlanFields } from "@/lib/ai/schemas";

// The draft read back to the doctor, line by line, before approval: what the
// AI understood, in plain spoken English, so a wrong dose or a missed allergy
// is heard. Pure: unit-tested in tests/unit/read-back.test.ts.

const spokenDate = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "long" });
};

export function readBackLines(name: string, f: PlanFields): string[] {
  const lines: string[] = [`Discharge summary for ${name}.`];
  if (f.notes) lines.push(`Diagnosis: ${f.notes}.`);
  if (f.medicines.length === 0) lines.push("No medicines are listed.");
  else {
    lines.push(`${f.medicines.length} medicine${f.medicines.length === 1 ? "" : "s"}.`);
    f.medicines.forEach((m, i) => {
      const parts = [m.name, m.dose, m.frequency, m.days ? `for ${m.days} days` : "number of days not given"].filter(Boolean);
      lines.push(`${i + 1}. ${parts.join(", ")}.`);
    });
  }
  lines.push(f.allergies?.length ? `Allergies: ${f.allergies.join(", ")}.` : "No allergy is recorded.");
  if (f.conditions?.length) lines.push(`Long-term illnesses: ${f.conditions.join(", ")}.`);
  if (f.warningSigns.length) lines.push(`${f.warningSigns.length} warning signs, including ${f.warningSigns.slice(0, 3).join(", ")}.`);
  const fu = spokenDate(f.followUpDate);
  lines.push(fu ? `Follow-up on ${fu}${f.followUpWith ? ` with ${f.followUpWith}` : ""}.` : "No follow-up date is given.");
  lines.push("Say verified to approve, edit to change something, or repeat to hear it again.");
  return lines;
}

/** What the doctor said after the read-back. Code decides; nothing fuzzy. */
export function readBackCommand(heard: string): "verify" | "edit" | "repeat" | null {
  const t = heard.toLowerCase();
  if (/\b(edit|change|wrong|galat|stop|no)\b/.test(t)) return "edit";
  if (/\b(repeat|again|dobara|phir se)\b/.test(t)) return "repeat";
  if (/\b(verified|verify|approve|approved|correct|confirm|confirmed|done|sahi hai|theek hai|thik hai)\b/.test(t)) return "verify";
  return null;
}
