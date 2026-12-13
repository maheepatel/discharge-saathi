import { allFields, type Template } from "./templates";
import type { Values } from "./extract";

// Scores and warning lines, by code, from the filled fields. Published scales:
// NEWS2 (Royal College of Physicians, SpO2 scale 1), Morse Fall Scale (sum of
// items; 45+ high risk per the VA toolkit), Braden (12 or less high risk),
// VIP (2+ re-site), GCS (E+V+M). Thresholds are for the nurse to act on under
// the hospital's own escalation policy; nothing here changes care by itself.

export type Score = { label: string; value: string; tone: "red" | "amber" | "green" | "neutral"; note?: string };

const num = (v: string | undefined): number | null => {
  if (!v) return null;
  const n = Number.parseFloat(v.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

export function tempC(v: string | undefined): number | null {
  const n = num(v);
  if (n === null) return null;
  return /°?\s*F/i.test(v ?? "") || n > 45 ? Math.round(((n - 32) * 5) / 9 * 10) / 10 : n;
}
export const systolic = (bp: string | undefined) => num(bp?.split("/")[0]);
export const diastolic = (bp: string | undefined) => num(bp?.split("/")[1]);

export function news2(v: Values): { total: number; parts: number; anyThree: boolean } | null {
  const pts: number[] = [];
  const rr = num(v.rr), sp = num(v.spo2), sbp = systolic(v.bp), hr = num(v.pulse), t = tempC(v.temp);
  if (rr !== null) pts.push(rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3);
  if (sp !== null) pts.push(sp <= 91 ? 3 : sp <= 93 ? 2 : sp <= 95 ? 1 : 0);
  if (v.o2) pts.push(v.o2 === "On oxygen" ? 2 : 0);
  if (sbp !== null) pts.push(sbp <= 90 ? 3 : sbp <= 100 ? 2 : sbp <= 110 ? 1 : sbp <= 219 ? 0 : 3);
  if (hr !== null) pts.push(hr <= 40 ? 3 : hr <= 50 ? 1 : hr <= 90 ? 0 : hr <= 110 ? 1 : hr <= 130 ? 2 : 3);
  if (v.avpu) pts.push(v.avpu === "Alert" ? 0 : 3);
  if (t !== null) pts.push(t <= 35 ? 3 : t <= 36 ? 1 : t <= 38 ? 0 : t <= 39 ? 1 : 2);
  if (pts.length < 3) return null;
  return { total: pts.reduce((a, b) => a + b, 0), parts: pts.length, anyThree: pts.includes(3) };
}

function choiceScore(t: Template, v: Values, key: string): number | null {
  const field = allFields(t).find((x) => x.key === key);
  const opt = field?.options?.find((o) => o.label === v[key]);
  return opt?.score ?? null;
}

export function scoresFor(t: Template, v: Values): Score[] {
  const keys = new Set(allFields(t).map((x) => x.key));
  const out: Score[] = [];
  if (keys.has("pulse") && keys.has("bp") && keys.has("spo2")) {
    const n = news2(v);
    if (n) {
      const tone = n.total >= 7 ? "red" : n.total >= 5 || n.anyThree ? "red" : n.total >= 1 ? "amber" : "green";
      const note = n.total >= 7 ? "Emergency review: call the doctor / rapid response now" : n.total >= 5 ? "Urgent doctor review, hourly observations" : n.anyThree ? "One reading scores 3: urgent ward doctor review" : n.total >= 1 ? "Nurse assessment, observe every 4-6 h" : "Routine observations";
      out.push({ label: `NEWS2${n.parts < 7 ? ` (${n.parts} of 7 readings)` : ""}`, value: String(n.total), tone, note });
    }
  }
  const intake = ["in_oral", "in_iv", "in_rt"].map((k) => num(v[k])).filter((x): x is number => x !== null);
  const output = ["urine", "out_drain", "out_vomit", "out_stool", "drain"].filter((k) => keys.has(k)).map((k) => num(v[k])).filter((x): x is number => x !== null);
  if (keys.has("in_oral") && keys.has("urine") && (intake.length || output.length)) {
    const bal = intake.reduce((a, b) => a + b, 0) - output.reduce((a, b) => a + b, 0);
    out.push({ label: "Fluid balance", value: `${bal > 0 ? "+" : ""}${bal} ml`, tone: "neutral", note: `In ${intake.reduce((a, b) => a + b, 0)} ml, out ${output.reduce((a, b) => a + b, 0)} ml` });
  }
  if (keys.has("bp") && t.id === "dengue") {
    const s = systolic(v.bp), d = diastolic(v.bp);
    if (s !== null && d !== null) out.push({ label: "Pulse pressure", value: `${s - d} mmHg`, tone: s - d <= 20 ? "red" : "green", ...(s - d <= 20 ? { note: "20 or less: shock warning in dengue, tell the doctor now" } : {}) });
  }
  const morseKeys = ["m_history", "m_secondary", "m_aid", "m_iv", "m_gait", "m_mental"];
  if (morseKeys.some((k) => keys.has(k))) {
    const parts = morseKeys.map((k) => choiceScore(t, v, k)).filter((x): x is number => x !== null);
    if (parts.length) {
      const m = parts.reduce((a, b) => a + b, 0);
      out.push({ label: `Morse fall score${parts.length < 6 ? ` (${parts.length} of 6 items)` : ""}`, value: String(m), tone: m >= 45 ? "red" : m >= 25 ? "amber" : "green", note: m >= 45 ? "High fall risk: fall precautions" : m >= 25 ? "Moderate fall risk" : "Low fall risk" });
    }
  }
  const morse = num(v.morse);
  if (morse !== null) out.push({ label: "Morse fall score", value: String(morse), tone: morse >= 45 ? "red" : morse >= 25 ? "amber" : "green", note: morse >= 45 ? "High fall risk: fall precautions" : morse >= 25 ? "Moderate fall risk" : "Low fall risk" });
  const braden = num(v.braden);
  if (braden !== null) out.push({ label: "Braden score", value: String(braden), tone: braden <= 12 ? "red" : braden <= 18 ? "amber" : "green", note: braden <= 9 ? "Very high pressure-injury risk" : braden <= 12 ? "High pressure-injury risk: 2-hourly turning" : braden <= 14 ? "Moderate risk" : braden <= 18 ? "Mild risk" : "Low risk" });
  if (keys.has("vip")) {
    const s = choiceScore(t, v, "vip");
    if (s !== null) out.push({ label: "VIP score", value: String(s), tone: s >= 2 ? "red" : s === 1 ? "amber" : "green", note: s >= 2 ? "Re-site the cannula" : s === 1 ? "Watch the site" : "Cannula site fine" });
  }
  const e = num(v.gcs_e), vv = num(v.gcs_v), mm = num(v.gcs_m);
  if (e !== null && vv !== null && mm !== null) {
    const g = e + vv + mm;
    out.push({ label: "GCS", value: `${g}/15 (E${e} V${vv} M${mm})`, tone: g <= 8 ? "red" : g <= 12 ? "amber" : "green", ...(g <= 8 ? { note: "8 or less: airway at risk, call the doctor now" } : {}) });
  }
  return out;
}

/** Single readings far outside normal, said plainly. Adults; child and newborn charts get none. */
export function warningsFor(t: Template, v: Values): string[] {
  if (t.id === "paeds" || t.id === "newborn") return [];
  const w: string[] = [];
  const sp = num(v.spo2), s = systolic(v.bp), hr = num(v.pulse), c = tempC(v.temp), rr = num(v.rr), g = num(v.grbs), plt = num(v.platelets), fhr = num(v.fhr);
  if (sp !== null && sp < 92) w.push(`SpO2 ${sp}% is low`);
  if (s !== null && s < 90) w.push(`Systolic BP ${s} is low`);
  if (s !== null && s >= 180) w.push(`Systolic BP ${s} is very high`);
  if (hr !== null && (hr > 130 || hr < 40)) w.push(`Pulse ${hr} is out of range`);
  if (c !== null && c >= 39.1) w.push(`High fever (${v.temp})`);
  if (rr !== null && (rr >= 25 || rr <= 8)) w.push(`Respiratory rate ${rr} is out of range`);
  if (g !== null && g < 70) w.push(`Blood sugar ${g} is low: treat hypoglycaemia per protocol`);
  if (g !== null && g > 300) w.push(`Blood sugar ${g} is very high`);
  if (plt !== null && plt < 20000) w.push(`Platelets ${plt} are very low`);
  if (fhr !== null && (fhr < 110 || fhr > 160)) w.push(`Foetal heart rate ${fhr} is outside 110-160`);
  if (v.reaction?.startsWith("Reaction")) w.push("Transfusion reaction: keep it stopped, tell the doctor");
  if (v.extravasation?.startsWith("Suspected")) w.push("Extravasation suspected: stop the infusion, tell the doctor");
  if (v.counts?.startsWith("Not correct")) w.push("Surgical count not correct: do not close, tell the surgeon");
  if (v.colour?.startsWith("Red")) w.push("Red triage: immediate care");
  return w;
}
