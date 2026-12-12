import { describe, expect, it } from "vitest";
import { extractByRules, mergeChecked } from "@/lib/nursing/extract";
import { news2, scoresFor, warningsFor } from "@/lib/nursing/scores";
import { allFields, guessPatientType, templateById, TEMPLATES, templatesFor } from "@/lib/nursing/templates";

const t = (id: string) => templateById(id)!;
const run = (id: string, text: string) => extractByRules(text, t(id));

describe("nursing templates", () => {
  it("has unique ids and unique field keys per template, and every template has fields", () => {
    expect(new Set(TEMPLATES.map((x) => x.id)).size).toBe(TEMPLATES.length);
    for (const x of TEMPLATES) expect(allFields(x).length).toBeGreaterThan(2);
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(30);
  });
  it("puts the best fits first for a patient type", () => {
    expect(templatesFor("fever")[0]!.forTypes).toContain("fever");
    expect(guessPatientType("c-section")).toBe("maternity");
    expect(guessPatientType("dengue fever")).toBe("fever");
    expect(guessPatientType("laparoscopic appendectomy")).toBe("surgical");
  });
});

describe("dictation per patient type (rules only)", () => {
  it("general vitals round with NEWS2", () => {
    const r = run("vitals", "Temperature 101 F, pulse 112, BP 100 by 60, SpO2 93 percent on room air, RR 22, patient alert, pain score 4 by 10.");
    expect(r.values).toMatchObject({ temp: "101 °F", pulse: "112", bp: "100/60", spo2: "93", rr: "22", o2: "Room air", avpu: "Alert", pain: "4" });
    expect(news2(r.values)?.total).toBe(2 + 2 + 2 + 2 + 1); // rr 2, spo2 2, sbp 2, hr 2, temp 1
    expect(scoresFor(t("vitals"), r.values)[0]!.tone).toBe("red");
  });
  it("dengue: platelets in k and lakh, haematocrit, pulse pressure warning", () => {
    const r = run("dengue", "Temp 99.2, pulse 96, BP 96/80, platelets 45k, PCV 46, oral intake 800 ml, IV fluids 1000 ml, urine 600 ml. Gum bleeding since morning. Doctor informed.");
    expect(r.values).toMatchObject({ platelets: "45000", hct: "46", in_oral: "800", in_iv: "1000", urine: "600", bp: "96/80" });
    expect(r.values.warning).toMatch(/gum bleeding/i);
    expect(r.values.informed).toMatch(/doctor informed/i);
    expect(scoresFor(t("dengue"), r.values).find((s) => s.label === "Pulse pressure")!.tone).toBe("red");
    expect(run("dengue", "platelet count 0.8 lakh").values.platelets).toBe("80000");
  });
  it("post-op: drain, wound, flatus", () => {
    const r = run("postop", "Post op day 1 appendectomy. BP 118/76, pulse 84. Wound dressing dry, no soakage. Drain 40 ml serous. Urine 900 ml. Passed flatus. Started sips. Mobilised to chair.");
    expect(r.values).toMatchObject({ drain: "40", urine: "900", flatus: "Yes", bp: "118/76" });
    expect(r.values.wound).toMatch(/dressing dry/i);
    expect(r.values.drain_type).toMatch(/serous/i);
  });
  it("diabetes: sugar, insulin units", () => {
    const r = run("diabetic", "GRBS 286 before lunch. Given 8 units Actrapid subcutaneous. Patient took lunch.");
    expect(r.values).toMatchObject({ grbs: "286", insulin_units: "8" });
    expect(r.values.insulin_type).toMatch(/actrapid/i);
  });
  it("maternity post-natal", () => {
    const r = run("postnatal", "BP 110/70, pulse 88, temperature 98.6. Uterus well contracted. Lochia moderate, no clots. Breastfeeding well. Baby active, cried well.");
    expect(r.values.uterus).toMatch(/well contracted/i);
    expect(r.values.lochia).toMatch(/lochia/i);
    expect(r.values.breast).toMatch(/breastfeeding/i);
    expect(r.values.baby).toMatch(/baby active/i);
  });
  it("child obs (no adult warnings)", () => {
    const r = run("paeds", "Weight 12.5 kg, temp 38.4 C, heart rate 140, RR 36, SpO2 97. Feeding poorly. 3 wet nappies. Child irritable.");
    expect(r.values).toMatchObject({ weight: "12.5", temp: "38.4 °C", pulse: "140", rr: "36", wet: "3" });
    expect(warningsFor(t("paeds"), r.values)).toEqual([]);
  });
  it("intake output balance", () => {
    const r = run("io", "Oral intake 1200 ml, IV fluids 1500 ml. Urine output 1800 ml, vomit 200 ml. 24 hours.");
    expect(scoresFor(t("io"), r.values).find((s) => s.label === "Fluid balance")!.value).toBe("+700 ml");
  });
  it("fall risk: 'no history of fall' beats 'history of fall'", () => {
    const r = run("risk", "No history of fall. Also diabetic. Uses walker. On IV line. Weak gait. Oriented. Braden 12.");
    expect(r.values).toMatchObject({ m_history: "No", m_aid: "Crutches, cane or walker", m_iv: "Yes", m_gait: "Weak", braden: "12" });
    const s = scoresFor(t("risk"), r.values);
    expect(s.find((x) => x.label.startsWith("Morse"))!.value).toBe(String(0 + 15 + 20 + 10 + 0 + 15));
    expect(s.find((x) => x.label === "Braden score")!.tone).toBe("red");
  });
  it("IV cannula VIP", () => {
    const r = run("iv", "Left forearm 20G cannula, inserted yesterday. Pain and redness at site. Removed and re-sited.");
    expect(r.values.vip).toMatch(/^2/);
    expect(scoresFor(t("iv"), r.values)[0]!.note).toMatch(/re-site/i);
  });
  it("transfusion reaction is a warning", () => {
    const r = run("transfusion", "One unit PRBC, bag number 2231, B positive. Started 10:30. Patient developed chills and rigors, stopped transfusion. BP 100/70, pulse 118.");
    expect(r.values.reaction).toMatch(/^Reaction/);
    expect(warningsFor(t("transfusion"), r.values).join(" ")).toMatch(/transfusion reaction/i);
  });
  it("neuro GCS total", () => {
    const r = run("neuro", "Eye opening 3, verbal 4, motor 6. Pupils equal reacting to light.");
    expect(scoresFor(t("neuro"), r.values).find((s) => s.label === "GCS")!.value).toBe("13/15 (E3 V4 M6)");
  });
  it("OPD triage slip", () => {
    const r = run("opd_triage", "Fever since 3 days with cough. Temp 100.8, pulse 98, BP 124/80, SpO2 98, weight 64 kg. Sent to doctor room.");
    expect(r.values).toMatchObject({ temp: "100.8 °F", weight: "64", spo2: "98" });
    expect(r.values.complaint).toMatch(/fever since 3 days/i);
  });
  it("pre-op checklist", () => {
    const r = run("preop", "Consent signed. Site marked. Nil by mouth since 10 pm. CBC and ECG reports attached. Two units cross match done. Jewellery removed. Pre medication given.");
    expect(r.values).toMatchObject({ consent: "Yes", site: "Yes", jewellery: "Yes" });
    expect(r.values.npo).toMatch(/10 pm/);
  });
  it("ICU flow sheet", () => {
    const r = run("icu_flow", "Pulse 104, BP 96/58 on noradrenaline 8 ml per hour. SpO2 95 on SIMV, FiO2 50, PEEP 8. pH 7.31, pCO2 48, lactate 3.2. GCS 9. Urine 40 ml.");
    expect(r.values).toMatchObject({ fio2: "50", peep: "8", ph: "7.31", pco2: "48", lactate: "3.2", gcs: "9", urine: "40" });
    expect(r.values.drips).toMatch(/noradrenaline/i);
  });
  it("labour: FHR outside range warns", () => {
    const r = run("labour", "FHR 100, os 6 cm, 3 contractions in 10 minutes lasting 40 seconds, liquor clear. BP 120/80.");
    expect(r.values).toMatchObject({ fhr: "100", dilation: "6" });
    expect(warningsFor(t("labour"), r.values).join(" ")).toMatch(/foetal heart/i);
  });
  it("dialysis", () => {
    const r = run("dialysis", "Pre weight 68.4 kg, post weight 66.1 kg, UF 2300 ml, blood flow 300. AV fistula good thrill. Cramps in last hour.");
    expect(r.values).toMatchObject({ pre_weight: "68.4", post_weight: "66.1", uf: "2300", qb: "300" });
    expect(r.values.problems).toMatch(/cramps/i);
  });
  it("an impossible number is not filled but flagged", () => {
    const r = run("vitals", "pulse 880, SpO2 140");
    expect(r.values.pulse).toBeUndefined();
    expect(r.unclear.length).toBe(2);
  });
  it("unplaced sentences go to remarks, nothing is lost", () => {
    const r = run("vitals", "BP 120/80. Son is staying with the patient tonight.");
    expect(r.values.remarks).toMatch(/son is staying/i);
  });
  it("model output is checked field by field", () => {
    const rules = run("vitals", "pulse 88");
    const m = mergeChecked(t("vitals"), { pulse: "90", spo2: "250", avpu: "Sleepy", bp: "80/120", temp: "38.2" }, rules);
    expect(m.values.pulse).toBe("90");
    expect(m.values.spo2).toBeUndefined();
    expect(m.values.avpu).toBeUndefined();
    expect(m.values.bp).toBeUndefined();
    expect(m.values.temp).toBe("38.2 °C");
  });
});
