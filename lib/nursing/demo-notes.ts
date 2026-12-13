// Ready-made dictations for the demo button in Nurse visits: the readings that
// matter for that format, spoken the way the form listens for them. They go
// into the note box like real dictation, so the same rules fill the form and
// the nurse still checks every field before saving.

const VITALS = "Temperature 99.2, pulse 92, respiratory rate 18, BP 110/70, SpO2 98 percent on room air, alert, pain score 2.";
const END = "Duty doctor informed, Dr. Rao. Plan: continue current treatment, next check in 4 hours.";

const NOTES: Record<string, string> = {
  vitals: `${VITALS} Blood sugar 132, urine output 900 ml. ${END}`,
  dengue: `${VITALS} Platelet count 120000, haematocrit 38. Oral intake 1200 ml, IV fluids 500 ml, urine output 900 ml. No warning signs, no bleeding, no abdominal pain, no vomiting. Duty doctor informed, Dr. Rao. Plan: continue oral fluids, repeat platelets tomorrow morning.`,
  diabetic: `Before lunch. Blood sugar 214. Insulin 8 units, regular insulin subcutaneous. Meal taken full. No low-sugar symptoms, no sweating. ${END}`,
  cardiac: `Temperature 98.6, pulse 84 regular, respiratory rate 18, BP 138/86, SpO2 96 percent on room air, alert, pain score 0, no chest pain. Weight 68 kg, urine output 1100 ml. ${END}`,
  postop: `Laparoscopic appendectomy, post operative day 1. ${VITALS} Wound clean and dry, dressing intact. Drain output 40 ml serous. No nausea or vomiting. Diet soft. Walking with support. Flatus passed. ${END}`,
  postnatal: `${VITALS} Uterus well contracted, fundus 2 fingers below umbilicus. Lochia moderate, red, no clots. Wound clean and dry. Breastfeeding well, good latch. Baby active, feeding well. ${END}`,
  wound: `Site lower abdomen, incision. Size 8 cm. Edges healthy, granulation, no redness. Discharge none. Not a pressure injury. Dressing done, clean and dry. ${END}`,
  discharge_note: `Condition at discharge stable, afebrile. Lines and drains removed, IV cannula removed. Medicines handed over with the medicine list. Teaching given on medicines, fluids and warning signs. Handed over to husband. Type routine discharge.`,
  sbar: `Situation: patient with dengue, platelets 38000 today, gum bleeding. Background: day 5 of fever, admitted 9 December. Assessment: pulse 122, BP 90/60, drowsy. Recommendation: please review now, consider platelet transfusion.`,
};

/** The demo dictation for a format; a vitals round for formats without their own. */
export function demoNote(templateId: string): string {
  return NOTES[templateId] ?? `${VITALS} ${END}`;
}
