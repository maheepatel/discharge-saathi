import type { Language } from "@/lib/config/constants";
import { withinDischargeWindow, type PatientGuess } from "@/lib/ai/schemas";
import type { PatientDetails } from "@/lib/intake/patient-details";
import { normalizeIndianPhone } from "@/lib/intake/sanitize";

// Picks each patient detail from, in order: what the nurse typed, what the
// keyword parser heard, what the model heard. Every value is validated here in
// code; nothing from the model is trusted as-is. Pure, unit-tested.

export type ResolvedPatient = { displayName: string; phone: string; language: Language; dischargeDate: string };
export type MissingField = "displayName" | "phone" | "dischargeDate";
export type ResolveResult = { ok: true; patient: ResolvedPatient } | { ok: false; missing: MissingField[] };

type Typed = { displayName?: string; phone?: string; language?: Language; dischargeDate?: string };

const cleanName = (v?: string | null) => {
  const n = (v ?? "").replace(/\s+/g, " ").trim();
  return n.length >= 2 && n.length <= 80 && !/\d{5,}/.test(n) ? n : null;
};

export function resolvePatient(
  sources: { typed: Typed; heard: PatientDetails; model: PatientGuess | null },
  today: string,
  now = Date.now(),
): ResolveResult {
  const { typed, heard, model } = sources;
  const name = cleanName(typed.displayName) ?? cleanName(heard.displayName) ?? cleanName(model?.displayName);
  const phone =
    normalizeIndianPhone(typed.phone ?? "") ??
    normalizeIndianPhone(heard.phone ?? "") ??
    normalizeIndianPhone(model?.phone ?? "");
  const validDate = (d?: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && withinDischargeWindow(d, now) ? d : null);
  const dischargeDate = validDate(typed.dischargeDate) ?? validDate(heard.dischargeDate) ?? validDate(model?.dischargeDate) ?? today;
  const language = typed.language ?? heard.language ?? model?.language ?? "hi-IN";

  const missing: MissingField[] = [];
  if (!name) missing.push("displayName");
  if (!phone) missing.push("phone");
  if (missing.length || !name || !phone) return { ok: false, missing };
  return { ok: true, patient: { displayName: name, phone, language, dischargeDate } };
}

export const MISSING_SPOKEN: Record<MissingField, string> = {
  displayName: "the patient's name",
  phone: "the family's WhatsApp number",
  dischargeDate: "the discharge date",
};
