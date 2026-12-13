// Nurse report formats. Each template is a list of fields the nurse fills by
// speaking; code (lib/nursing/extract.ts) and, when available, a model fill
// them from the dictation, then the nurse checks every field before saving.
//
// Formats follow common Indian ward practice (NABH-style TPR chart,
// intake-output chart, nursing assessment, progress notes) and standard
// scores: NEWS2 (Royal College of Physicians), Morse Fall Scale, Braden,
// VIP (Jackson) cannula score, Glasgow Coma Scale. Score maths and warning
// lines live in lib/nursing/scores.ts, in code, never in the model.

export type Choice = { label: string; say: string[]; score?: number };
export type Field = {
  key: string;
  label: string;
  kind: "number" | "bp" | "text" | "choice";
  unit?: string;
  /** Spoken words that name this field, lowercase. Hinglish included. */
  say: string[];
  options?: Choice[];
  /** Words said AFTER the number ("8 units", "3 wet nappies"). */
  after?: string[];
  /** Plausible range for a spoken number; outside it the field stays empty and is listed as unclear. */
  min?: number;
  max?: number;
};
export type Section = { title: string; fields: Field[] };
export type Template = { id: string; title: string; purpose: string; forTypes: PatientType[] | "all"; sections: Section[] };

export const PATIENT_TYPES = [
  { id: "general", label: "General medical (ward)" },
  { id: "surgical", label: "Surgical / after operation" },
  { id: "fever", label: "Fever, dengue, infection" },
  { id: "diabetes", label: "Diabetes" },
  { id: "maternity", label: "Maternity / after delivery or C-section" },
  { id: "child", label: "Child (paediatric)" },
  { id: "cardiac", label: "Heart, BP, chest pain" },
  { id: "critical", label: "Critical care (ICU / HDU)" },
  { id: "elderly", label: "Elderly or bedridden" },
  { id: "opd", label: "OPD / clinic visit (Mohalla clinic, PHC)" },
  { id: "emergency", label: "Emergency / casualty" },
  { id: "newborn", label: "Newborn" },
  { id: "dialysis", label: "Dialysis (kidney)" },
  { id: "oncology", label: "Cancer care (chemotherapy)" },
] as const;
export type PatientType = (typeof PATIENT_TYPES)[number]["id"];

// ---- shared fields ---------------------------------------------------------

const f = {
  temp: { key: "temp", label: "Temperature", kind: "number", unit: "°F / °C", say: ["temperature", "temp", "fever", "bukhar", "tapman"], min: 30, max: 110 },
  pulse: { key: "pulse", label: "Pulse", kind: "number", unit: "/min", say: ["pulse rate", "pulse", "heart rate", "hr", "nadi", "dhadkan"], min: 20, max: 250 },
  rr: { key: "rr", label: "Respiratory rate", kind: "number", unit: "/min", say: ["respiratory rate", "respiration", "resp rate", "rr", "breathing rate", "saans"], min: 4, max: 80 },
  bp: { key: "bp", label: "Blood pressure", kind: "bp", unit: "mmHg", say: ["blood pressure", "bp"] },
  spo2: { key: "spo2", label: "SpO2", kind: "number", unit: "%", say: ["spo2", "sp o2", "saturation", "sats", "oxygen saturation", "sat"], min: 50, max: 100 },
  o2: {
    key: "o2", label: "Oxygen", kind: "choice", say: [],
    options: [
      { label: "Room air", say: ["room air", "on air", "without oxygen", "no oxygen"], score: 0 },
      { label: "On oxygen", say: ["on oxygen", "oxygen support", "o2 support", "nasal prongs", "face mask", "on o2", "litres oxygen", "liters oxygen", "l of oxygen", "nrbm"], score: 2 },
    ],
  },
  avpu: {
    key: "avpu", label: "Consciousness (ACVPU)", kind: "choice", say: [],
    options: [
      { label: "Alert", say: ["alert", "conscious and oriented", "conscious oriented", "oriented", "hosh mein"], score: 0 },
      { label: "New confusion", say: ["confused", "confusion", "disoriented", "drowsy"], score: 3 },
      { label: "Responds to voice", say: ["responds to voice", "responding to voice", "response to voice"], score: 3 },
      { label: "Responds to pain", say: ["responds to pain", "responding to pain", "response to pain"], score: 3 },
      { label: "Unresponsive", say: ["unresponsive", "unconscious", "not responding", "behosh"], score: 3 },
    ],
  },
  pain: { key: "pain", label: "Pain score", kind: "number", unit: "/10", say: ["pain score", "pain scale", "pain", "dard"], min: 0, max: 10 },
  grbs: { key: "grbs", label: "Blood sugar (GRBS)", kind: "number", unit: "mg/dL", say: ["grbs", "rbs", "cbg", "blood sugar", "sugar", "glucose", "fbs", "ppbs"], min: 20, max: 800 },
  weight: { key: "weight", label: "Weight", kind: "number", unit: "kg", say: ["weight", "wazan", "wt"], min: 0.5, max: 300 },
  urine: { key: "urine", label: "Urine output", kind: "number", unit: "ml", say: ["urine output", "urine", "peshab", "catheter output", "foley output", "uo"], min: 0, max: 10000 },
  remarks: { key: "remarks", label: "Other remarks", kind: "text", say: [] },
  plan: { key: "plan", label: "Plan / to do", kind: "text", say: ["plan", "to do", "todo", "continue", "monitor", "next", "will ", "to be "] },
  informed: { key: "informed", label: "Doctor informed", kind: "text", say: ["informed", "dr ", "doctor told", "dr told", "rmo", "duty doctor", "consultant", "called doctor", "bataya"] },
} satisfies Record<string, Field>;

const yesNo = (yes: string[], no: string[]): Choice[] => [
  { label: "Yes", say: yes, score: 1 },
  { label: "No", say: no, score: 0 },
];
const text = (key: string, label: string, say: string[]): Field => ({ key, label, kind: "text", say });
const num = (key: string, label: string, unit: string, say: string[], min: number, max: number): Field => ({ key, label, kind: "number", unit, say, min, max });
const vitals: Section = { title: "Vital signs", fields: [f.temp, f.pulse, f.rr, f.bp, f.spo2, f.o2, f.avpu, f.pain] };
const end: Section = { title: "Actions", fields: [f.informed, f.plan, f.remarks] };

export const TEMPLATES: readonly Template[] = [
  {
    id: "vitals", title: "Vital signs and NEWS2 (TPR chart)", forTypes: "all",
    purpose: "Routine observation round. NEWS2 is worked out by code from the numbers.",
    sections: [vitals, { title: "Extra", fields: [f.grbs, f.urine] }, end],
  },
  {
    id: "admission", title: "Admission nursing assessment", forTypes: "all",
    purpose: "First assessment when the patient reaches the ward.",
    sections: [
      { title: "Admission details", fields: [text("uhid", "UHID / IP number", ["uhid", "ip number", "ipd number", "ip no", "registration number", "reg no"]), text("mode", "Mode of admission", ["walked in", "wheelchair", "stretcher", "ambulance", "referred", "via casualty", "via opd", "mode of admission"])] },
      { title: "Reason for admission", fields: [text("complaint", "Presenting complaint", ["complaint", "c/o", "complains of", "admitted with", "admitted for", "came with", "presenting"]), text("history", "Past history", ["history", "known case", "k/c/o", "h/o", "diabetic", "hypertensive", "past"]), text("allergies", "Allergies", ["allergy", "allergic", "nkda", "no known drug"]), text("current_meds", "Current medicines", ["currently on", "taking", "on tab", "regular medicine", "home medicine"])] },
      vitals,
      { title: "Body and care needs", fields: [f.weight, num("height", "Height", "cm", ["height", "lambai"], 30, 230), text("mobility", "Mobility", ["walks", "walking", "mobile", "bedridden", "bed bound", "wheelchair", "ambulat", "mobility"]), text("diet", "Diet", ["diet", "nbm", "nil by mouth", "eating", "khana", "feeding"]), text("skin", "Skin", ["skin", "pressure sore", "bedsore", "rash"]), text("lines", "Lines and tubes", ["cannula", "iv line", "catheter", "ryles", "ng tube", "drain", "foley"]), text("belongings", "Belongings handed over", ["belonging", "valuables", "jewellery", "jewelry", "mobile phone"])] },
      { title: "Risk screening", fields: [num("morse", "Fall risk (Morse score)", "", ["morse score", "morse", "fall risk score"], 0, 125), num("braden", "Pressure risk (Braden score)", "", ["braden score", "braden"], 6, 23), text("nutrition", "Nutrition screening", ["nutrition", "malnourished", "poor appetite", "weight loss", "must score"]), text("psychosocial", "Psychosocial / safety", ["anxious", "depressed", "alone", "attendant", "safety", "vulnerable", "psychosocial"])] },
      end,
    ],
  },
  {
    id: "shift", title: "Shift progress note (SOAP)", forTypes: "all",
    purpose: "What happened this shift: what the patient says, what you saw, your view, the plan.",
    sections: [
      { title: "SOAP", fields: [text("subjective", "S: Patient says", ["says", "complains", "c/o", "feels", "feeling", "reports", "bol raha", "bol rahi"]), text("objective", "O: Seen / measured", ["observed", "noted", "found", "seen", "on examination", "o/e"]), text("assessment", "A: Assessment", ["stable", "improving", "worsening", "deteriorat", "condition", "better", "worse"]), f.plan] },
      { title: "Numbers", fields: [f.temp, f.pulse, f.bp, f.spo2, f.rr, f.pain] },
      { title: "Actions", fields: [f.informed, f.remarks] },
    ],
  },
  {
    id: "sbar", title: "SBAR handover or doctor call", forTypes: "all",
    purpose: "Structured message for handover or for calling the doctor.",
    sections: [
      { title: "SBAR", fields: [text("situation", "S: Situation", ["calling about", "situation", "right now", "currently", "suddenly", "since"]), text("background", "B: Background", ["admitted", "known case", "k/c/o", "post op", "diagnosis", "background", "day "]), text("assessment", "A: Assessment", ["i think", "concerned", "worried", "looks", "seems", "assessment"]), text("recommendation", "R: Recommendation / request", ["please", "request", "need", "suggest", "review", "recommend", "should"])] },
      { title: "Numbers", fields: [f.temp, f.pulse, f.bp, f.spo2, f.rr, f.avpu] },
      { title: "Actions", fields: [f.remarks] },
    ],
  },
  {
    id: "io", title: "Intake and output chart", forTypes: ["surgical", "fever", "critical", "cardiac", "maternity", "child", "general"],
    purpose: "Fluids in and out in ml. Balance is worked out by code.",
    sections: [
      { title: "Intake (ml)", fields: [num("in_oral", "Oral", "ml", ["oral intake", "orally", "oral", "by mouth", "drank", "pani", "liquid"], 0, 10000), num("in_iv", "IV fluids", "ml", ["iv fluids", "iv fluid", "ivf", "iv", "drip", "infusion", "ns ", "rl ", "dns"], 0, 10000), num("in_rt", "Tube feed (RT)", "ml", ["ryles", "rt feed", "tube feed", "ng feed", "rt"], 0, 5000)] },
      { title: "Output (ml)", fields: [f.urine, num("out_drain", "Drain", "ml", ["drain"], 0, 5000), num("out_vomit", "Vomit", "ml", ["vomit", "vomiting", "ulti", "emesis"], 0, 5000), num("out_stool", "Stool", "ml", ["stool", "motion", "loose", "latrine"], 0, 5000)] },
      { title: "Period", fields: [text("period", "Hours covered", ["hours", "hrs", "shift", "since morning", "since night", "24 hour"]), f.remarks] },
    ],
  },
  {
    id: "meds", title: "Medicines given (MAR)", forTypes: "all",
    purpose: "Which medicines were given, held or refused, with dose, route and time.",
    sections: [
      { title: "Medicines", fields: [text("given", "Given (drug, dose, route, time)", ["given", "administered", "gave", "inj", "injection", "tab", "tablet", "syrup", "iv ", " im", " sc", "dose", "di "]), text("held", "Held or refused, with reason", ["held", "withheld", "not given", "refused", "omitted", "skipped", "nahi li"]), text("prn", "SOS / PRN given and why", ["sos", "prn", "as needed", "for pain", "for fever"]), text("reaction", "Any reaction", ["reaction", "rash", "itching", "allergic", "side effect"])] },
      end,
    ],
  },
  {
    id: "postop", title: "Post-operative observation", forTypes: ["surgical", "maternity"],
    purpose: "Checks after an operation: vitals, pain, wound, drain, urine, bowel, walking.",
    sections: [
      { title: "Operation", fields: [text("procedure", "Operation done", ["post op", "post-op", "operated", "surgery", "lscs", "appendectomy", "lap ", "procedure"]), num("pod", "Day after operation (POD)", "", ["pod", "post op day", "postoperative day", "day"], 0, 60)] },
      vitals,
      { title: "Wound and tubes", fields: [text("wound", "Wound / dressing", ["wound", "dressing", "incision", "suture", "stitch", "soakage", "oozing", "dry"]), f.urine, num("drain", "Drain output", "ml", ["drain"], 0, 5000), text("drain_type", "Drain character", ["serous", "haemoserous", "hemoserous", "sanguineous", "bloody", "purulent"])] },
      { title: "Recovery", fields: [{ key: "flatus", label: "Flatus passed", kind: "choice", say: [], options: yesNo(["passed flatus", "flatus passed", "passing flatus", "passed gas", "gas pass"], ["no flatus", "not passed flatus", "flatus not passed"]) }, text("nausea", "Nausea / vomiting", ["nausea", "vomit", "ulti"]), text("diet", "Diet", ["nbm", "nil by mouth", "sips", "liquid diet", "soft diet", "diet", "orally allowed"]), text("mobility", "Walking", ["ambulat", "mobilised", "mobilized", "walked", "sat up", "chal"])] },
      end,
    ],
  },
  {
    id: "dengue", title: "Dengue / fever monitoring", forTypes: ["fever"],
    purpose: "Every 4 to 6 hours: vitals, pulse pressure, platelets, haematocrit, fluids, warning signs (CDC/WHO).",
    sections: [
      vitals,
      { title: "Blood tests", fields: [num("platelets", "Platelets", "/µL", ["platelet count", "platelets", "platelet", "plt"], 1000, 1500000), num("hct", "Haematocrit (PCV)", "%", ["haematocrit", "hematocrit", "hct", "pcv"], 10, 75)] },
      { title: "Fluids", fields: [num("in_oral", "Oral intake", "ml", ["oral intake", "orally", "oral", "drank", "pani"], 0, 10000), num("in_iv", "IV fluids", "ml", ["iv fluids", "iv fluid", "ivf", "iv", "drip"], 0, 10000), f.urine] },
      { title: "Warning signs", fields: [text("warning", "Warning signs seen", ["abdominal pain", "pain abdomen", "pet dard", "vomit", "bleed", "gum", "nose bleed", "black stool", "lethargy", "restless", "drowsy", "cold", "clammy"])] },
      end,
    ],
  },
  {
    id: "diabetic", title: "Diabetic chart (GRBS and insulin)", forTypes: ["diabetes"],
    purpose: "Sugar readings with the insulin given and the meal.",
    sections: [
      { title: "Reading", fields: [f.grbs, text("timing", "When", ["fasting", "before breakfast", "before lunch", "before dinner", "after", "bedtime", "pre meal", "post meal", "random"])] },
      { title: "Insulin", fields: [{ ...num("insulin_units", "Insulin dose", "units", ["insulin"], 0, 200), after: ["units", "unit", "iu"] }, text("insulin_type", "Insulin type and route", ["actrapid", "regular", "glargine", "lantus", "mixtard", "novorapid", "humulin", "sc", "subcutaneous", "insulin"])] },
      { title: "Meal and symptoms", fields: [text("meal", "Meal taken", ["breakfast", "lunch", "dinner", "meal", "ate", "khana"]), text("hypo", "Low-sugar symptoms", ["sweating", "shaking", "giddy", "dizzy", "hypo", "chakkar"])] },
      end,
    ],
  },
  {
    id: "postnatal", title: "Post-natal / post-C-section check", forTypes: ["maternity"],
    purpose: "Mother after delivery: vitals, uterus, bleeding (lochia), wound, feeding, baby.",
    sections: [
      vitals,
      { title: "Mother", fields: [text("uterus", "Uterus (fundus)", ["uterus", "fundus", "fundal", "well contracted", "contracted", "boggy"]), text("lochia", "Lochia / bleeding", ["lochia", "bleeding", "pv bleed", "pad", "clots"]), text("wound", "Wound / perineum", ["wound", "stitch", "suture", "perineum", "episiotomy", "dressing"]), f.urine, text("breast", "Breastfeeding", ["breast", "feeding", "latch", "doodh"])] },
      { title: "Baby", fields: [text("baby", "Baby status", ["baby", "newborn", "neonate", "bachcha", "cried", "jaundice"])] },
      end,
    ],
  },
  {
    id: "paeds", title: "Child observation (paediatric)", forTypes: ["child"],
    purpose: "Child round: weight, vitals, feeding, wet nappies, activity.",
    sections: [
      { title: "Vitals", fields: [f.weight, f.temp, f.pulse, f.rr, f.spo2, f.avpu] },
      { title: "Care", fields: [text("feeding", "Feeding", ["feed", "feeding", "breastfed", "formula", "eating", "doodh", "khana"]), { ...num("wet", "Wet nappies", "", ["wet nappies", "wet diapers"], 0, 30), after: ["wet nappies", "wet diapers", "nappies", "diapers"] }, text("activity", "Activity", ["active", "playful", "lethargic", "irritable", "crying", "sleepy"]), text("parents", "Parents told", ["mother", "father", "parents", "family"])] },
      end,
    ],
  },
  {
    id: "cardiac", title: "Cardiac monitoring", forTypes: ["cardiac"],
    purpose: "Chest pain, rhythm and fluid watch.",
    sections: [
      vitals,
      { title: "Heart", fields: [text("chest_pain", "Chest pain", ["chest pain", "chest discomfort", "seene mein dard", "angina"]), text("rhythm", "ECG / monitor rhythm", ["ecg", "rhythm", "sinus", "af ", "monitor", "ectopic"]), text("breath", "Breathlessness / swelling", ["breathless", "dyspnoea", "dyspnea", "orthopnea", "swelling", "edema", "oedema", "saans phool"]), f.urine, f.weight] },
      end,
    ],
  },
  {
    id: "neuro", title: "Neuro observation (GCS)", forTypes: ["critical"],
    purpose: "Glasgow Coma Scale, pupils and limb power. GCS total is added by code.",
    sections: [
      { title: "Glasgow Coma Scale", fields: [num("gcs_e", "Eyes (E 1-4)", "", ["eye opening", "eyes", "e "], 1, 4), num("gcs_v", "Verbal (V 1-5)", "", ["verbal", "v "], 1, 5), num("gcs_m", "Motor (M 1-6)", "", ["motor", "m "], 1, 6)] },
      { title: "Pupils and limbs", fields: [text("pupils", "Pupils", ["pupil", "perl", "reacting to light", "dilated", "constricted"]), text("limbs", "Limb power", ["power", "limb", "weakness", "moves all"])] },
      vitals,
      end,
    ],
  },
  {
    id: "wound", title: "Wound and dressing care", forTypes: ["surgical", "elderly", "diabetes"],
    purpose: "Wound site, size, look, discharge and the dressing done.",
    sections: [
      { title: "Wound", fields: [text("site", "Site", ["site", "on the", "over", "left", "right", "sacral", "heel", "abdomen", "leg", "foot"]), text("size", "Size", ["cm", "size", "length", "width", "depth"]), text("look", "Wound bed / edges", ["slough", "granulation", "necrotic", "red", "healthy", "edges", "gaping", "redness"]), text("exudate", "Discharge", ["discharge", "exudate", "pus", "serous", "smell", "odour", "odor"]), { key: "stage", label: "Pressure injury stage", kind: "choice", say: [], options: [{ label: "Not a pressure injury", say: ["not a pressure", "surgical wound", "incision"] }, { label: "Stage 1", say: ["stage 1", "stage one", "grade 1"] }, { label: "Stage 2", say: ["stage 2", "stage two", "grade 2"] }, { label: "Stage 3", say: ["stage 3", "stage three", "grade 3"] }, { label: "Stage 4", say: ["stage 4", "stage four", "grade 4"] }] }] },
      { title: "Care", fields: [text("dressing", "Dressing done", ["dressing", "cleaned", "betadine", "saline", "gauze", "changed"]), f.pain] },
      end,
    ],
  },
  {
    id: "risk", title: "Fall and pressure-injury risk (Morse, Braden)", forTypes: ["elderly", "general", "surgical", "critical"],
    purpose: "Morse Fall Scale items (total by code) and the Braden score.",
    sections: [
      { title: "Morse Fall Scale", fields: [
        { key: "m_history", label: "Fell in last 3 months", kind: "choice", say: [], options: [{ label: "No", say: ["no history of fall", "no previous fall", "no fall history", "never fallen"], score: 0 }, { label: "Yes", say: ["history of fall", "fell", "previous fall", "h/o fall", "gir gaye", "giri thi"], score: 25 }] },
        { key: "m_secondary", label: "More than one diagnosis", kind: "choice", say: [], options: [{ label: "No", say: ["single diagnosis", "no other illness", "one diagnosis"], score: 0 }, { label: "Yes", say: ["secondary diagnosis", "more than one diagnosis", "also diabetic", "also hypertensive", "multiple diagnos", "comorbid"], score: 15 }] },
        { key: "m_aid", label: "Walking aid", kind: "choice", say: [], options: [{ label: "None / bed rest / nurse helps", say: ["no aid", "bed rest", "bedrest", "nurse assist", "walks without", "independent"], score: 0 }, { label: "Crutches, cane or walker", say: ["crutch", "cane", "walker", "stick", "lathi"], score: 15 }, { label: "Holds furniture", say: ["furniture", "holds the wall", "holds bed"], score: 30 }] },
        { key: "m_iv", label: "IV line / heparin lock", kind: "choice", say: [], options: [{ label: "No", say: ["no iv", "no cannula", "no line"], score: 0 }, { label: "Yes", say: ["iv line", "cannula", "on iv", "heparin lock", "drip"], score: 20 }] },
        { key: "m_gait", label: "Gait", kind: "choice", say: [], options: [{ label: "Normal / bed rest / wheelchair", say: ["normal gait", "gait normal", "wheelchair", "steady"], score: 0 }, { label: "Weak", say: ["weak gait", "gait weak", "weak", "kamzor"], score: 10 }, { label: "Impaired", say: ["impaired gait", "gait impaired", "unsteady", "shuffling", "staggering"], score: 20 }] },
        { key: "m_mental", label: "Mental status", kind: "choice", say: [], options: [{ label: "Knows own limits", say: ["knows limits", "oriented to own ability", "oriented", "aware of limits"], score: 0 }, { label: "Forgets limits", say: ["forgets limit", "overestimates", "confused", "not aware of limits"], score: 15 }] },
      ] },
      { title: "Braden scale", fields: [num("braden", "Braden total (6-23)", "", ["braden score", "braden"], 6, 23), text("skin", "Skin check", ["skin", "redness", "sacrum", "heel", "bedsore", "pressure area"])] },
      { title: "Precautions", fields: [text("precautions", "Precautions taken", ["side rails", "bed rails", "call bell", "position change", "turning", "air mattress", "fall precaution", "attendant"]), f.remarks] },
    ],
  },
  {
    id: "iv", title: "IV cannula check (VIP score)", forTypes: "all",
    purpose: "Cannula site check each shift. VIP 2 or more: re-site the cannula.",
    sections: [
      { title: "Cannula", fields: [text("site", "Site and size", ["left", "right", "hand", "forearm", "cubital", "gauge", "18g", "20g", "22g", "24g", "site"]), text("inserted", "Inserted on", ["inserted", "put on", "since", "day"]), { key: "vip", label: "VIP score", kind: "choice", say: [], options: [
        { label: "0: healthy site", say: ["site healthy", "healthy site", "no redness", "no swelling", "vip 0", "vip zero", "patent"], score: 0 },
        { label: "1: slight pain or redness", say: ["slight pain", "slight redness", "mild redness", "vip 1", "vip one"], score: 1 },
        { label: "2: pain, redness or swelling (2 signs)", say: ["pain and redness", "redness and swelling", "pain and swelling", "vip 2", "vip two"], score: 2 },
        { label: "3: pain, redness and hard vein", say: ["induration", "hard vein", "palpable cord", "vip 3", "vip three"], score: 3 },
        { label: "4: all signs, vein cord", say: ["vip 4", "vip four", "extensive"], score: 4 },
        { label: "5: thrombophlebitis", say: ["thrombophlebitis", "vip 5", "vip five", "pus at site"], score: 5 },
      ] }, text("action", "Action", ["flushed", "removed", "re-sited", "resited", "changed", "new cannula", "dressing changed"])] },
      { title: "Notes", fields: [f.remarks] },
    ],
  },
  {
    id: "transfusion", title: "Blood transfusion monitoring", forTypes: ["fever", "maternity", "surgical", "critical", "general"],
    purpose: "Product and bag check, vitals before, at 15 minutes and at the end, any reaction.",
    sections: [
      { title: "Product", fields: [text("product", "Product", ["prbc", "packed cell", "whole blood", "ffp", "platelet", "rdp", "sdp", "cryo", "unit of"]), text("bag", "Bag number and group", ["bag", "unit number", "group", "positive", "negative", "cross match", "crossmatch"]), text("start", "Start and end time", ["started", "start", "completed", "ended", "finished"])] },
      vitals,
      { title: "Reaction", fields: [{ key: "reaction", label: "Reaction", kind: "choice", say: [], options: [{ label: "No reaction", say: ["no reaction", "no transfusion reaction", "tolerated well", "uneventful"], score: 0 }, { label: "Reaction: transfusion stopped", say: ["reaction", "chills", "rigors", "rash", "itching", "breathless", "stopped transfusion"], score: 1 }] }] },
      end,
    ],
  },
  // ---- added from Indian ward and clinic practice (OPD to ICU) ----
  {
    id: "opd_triage", title: "OPD triage and vitals slip", forTypes: ["opd", "general", "fever", "child"],
    purpose: "Clinic or OPD visit: complaint, baseline vitals, red flags. Fast, one slip per visit.",
    sections: [
      { title: "Visit", fields: [text("complaint", "Chief complaint and duration", ["complaint", "c/o", "complains", "since", "days", "fever", "cough", "cold", "pain"]), text("redflags", "Red flags", ["breathless", "chest pain", "unconscious", "fits", "seizure", "bleeding", "severe", "dehydrat", "red flag"])] },
      { title: "Vitals", fields: [f.temp, f.pulse, f.bp, f.spo2, f.rr, f.weight, f.grbs] },
      { title: "Next", fields: [text("sent_to", "Sent to", ["sent to", "referred", "doctor room", "consult", "casualty", "lab"]), f.remarks] },
    ],
  },
  {
    id: "procedure", title: "Minor procedure / injection register", forTypes: ["opd", "emergency", "general"],
    purpose: "Injection, nebulisation or dressing in OPD: drug, dose, route, site, batch, watch after.",
    sections: [
      { title: "Procedure", fields: [text("what", "Procedure", ["injection", "inj", "nebuli", "dressing", "suturing", "tt", "tetanus", "catheter", "procedure"]), text("drug", "Drug, dose and route", ["mg", "ml", "units", "im", "iv", "sc", "dose", "route"]), text("site", "Site", ["deltoid", "gluteal", "buttock", "arm", "thigh", "site"]), text("batch", "Batch and expiry", ["batch", "expiry", "exp", "lot"]), text("observation", "Watched after", ["observed", "observation", "minutes", "no reaction", "reaction"])] },
      { title: "Notes", fields: [f.remarks] },
    ],
  },
  {
    id: "daycare", title: "Day-care / observation sheet", forTypes: ["opd", "emergency", "fever"],
    purpose: "Short stay (IV fluids, fever watch): vitals before and after treatment.",
    sections: [
      { title: "Treatment", fields: [text("treatment", "Treatment given", ["iv fluid", "ns", "rl", "drip", "injection", "nebuli", "given", "started"]), num("in_iv", "IV fluid given", "ml", ["iv fluids", "iv fluid", "ivf", "drip"], 0, 5000)] },
      { title: "Before", fields: [num("pre_pulse", "Pulse before", "/min", ["pulse before", "initial pulse", "pre pulse"], 20, 250), text("pre_bp", "BP before", ["bp before", "initial bp", "pre bp"]), text("pre_temp", "Temperature before", ["temperature before", "initial temperature", "pre temp"])] },
      { title: "After (now)", fields: [f.temp, f.pulse, f.bp, f.spo2] },
      { title: "Outcome", fields: [text("outcome", "Outcome", ["sent home", "discharged", "admitted", "referred", "better", "relieved"]), f.remarks] },
    ],
  },
  {
    id: "care_plan", title: "Nursing care plan (NCP)", forTypes: "all",
    purpose: "Nursing diagnosis, goal, interventions and evaluation (NABH reassessment).",
    sections: [
      { title: "Care plan", fields: [text("diagnosis", "Nursing diagnosis / problem", ["diagnosis", "problem", "risk for", "impaired", "acute pain", "hyperthermia", "deficient"]), text("goal", "Goal (SMART)", ["goal", "within", "by evening", "by tomorrow", "will maintain", "will report"]), text("interventions", "Interventions", ["intervention", "give", "monitor", "turn", "encourage", "position", "tepid", "sponging", "educate"]), text("evaluation", "Evaluation", ["evaluation", "achieved", "partially", "not achieved", "improved", "reduced"])] },
      { title: "Notes", fields: [f.remarks] },
    ],
  },
  {
    id: "fdar", title: "Focus note (FDAR)", forTypes: "all",
    purpose: "One problem: Focus, Data, Action, Response. Common on acute and post-op wards.",
    sections: [
      { title: "FDAR", fields: [text("focus", "F: Focus", ["focus", "regarding", "acute pain", "fever", "vomiting", "anxiety", "problem"]), text("data", "D: Data", ["data", "observed", "noted", "complains", "score", "says"]), text("action", "A: Action", ["action", "given", "done", "applied", "administered", "informed"]), text("response", "R: Response", ["response", "after", "reduced", "relieved", "settled", "improved", "no change"])] },
      { title: "Numbers", fields: [f.pain, f.temp, f.pulse, f.bp] },
      { title: "Notes", fields: [f.remarks] },
    ],
  },
  {
    id: "preop", title: "Pre-operative checklist", forTypes: ["surgical", "maternity"],
    purpose: "Before sending to OT: consent, site marking, nil by mouth, reports, blood, jewellery.",
    sections: [
      { title: "Checks", fields: [
        { key: "consent", label: "Surgery and anaesthesia consent signed", kind: "choice", say: [], options: yesNo(["consent signed", "consent taken", "consent done", "consent obtained"], ["consent not signed", "no consent", "consent pending"]) },
        { key: "site", label: "Site marked", kind: "choice", say: [], options: yesNo(["site marked", "marking done", "site marking done"], ["site not marked", "marking pending"]) },
        text("npo", "Nil by mouth since", ["nbm", "nil by mouth", "npo", "fasting since", "nothing by mouth"]),
        text("reports", "Lab, ECG, X-ray reports", ["report", "ecg", "x-ray", "xray", "cbc", "lab"]),
        text("blood", "Blood grouping / cross-match", ["cross match", "crossmatch", "blood arranged", "units arranged", "grouping"]),
        { key: "jewellery", label: "Jewellery, dentures, nail polish removed", kind: "choice", say: [], options: yesNo(["jewellery removed", "jewelry removed", "ornaments removed", "dentures removed", "removed all"], ["jewellery not removed", "not removed"]) },
        text("prep", "Skin prep, catheter, IV line", ["shaved", "skin prep", "part prepared", "catheter", "cannula", "iv line"]),
        text("premed", "Pre-medication given", ["premedication", "pre medication", "premed", "pre-med", "antibiotic given"]),
      ] },
      vitals,
      end,
    ],
  },
  {
    id: "who_ssc", title: "WHO surgical safety checklist (OT)", forTypes: ["surgical", "maternity"],
    purpose: "Read aloud in OT: Sign in, Time out, Sign out (counts correct).",
    sections: [
      { title: "Sign in (before anaesthesia)", fields: [text("sign_in", "Sign in", ["identity confirmed", "site confirmed", "consent confirmed", "anaesthesia check", "pulse oximeter", "allergy", "airway", "blood loss risk", "sign in"])] },
      { title: "Time out (before incision)", fields: [text("time_out", "Time out", ["team introduced", "time out", "antibiotic given", "imaging displayed", "critical events", "incision"])] },
      { title: "Sign out (before leaving OT)", fields: [{ key: "counts", label: "Sponge, instrument, needle counts", kind: "choice", say: [], options: [{ label: "Correct", say: ["counts correct", "count correct", "counts complete", "all counts correct"] }, { label: "Not correct: told surgeon", say: ["count incorrect", "count not correct", "count mismatch", "missing sponge", "missing instrument"] }] }, text("specimen", "Specimen labelled", ["specimen", "sample", "labelled", "histopath"]), text("sign_out", "Other sign-out notes", ["procedure recorded", "equipment problem", "recovery concerns", "sign out"])] },
      { title: "Notes", fields: [f.remarks] },
    ],
  },
  {
    id: "triage_er", title: "Emergency triage (casualty)", forTypes: ["emergency"],
    purpose: "Triage colour, MLC status, ABCDE primary survey, first treatment.",
    sections: [
      { title: "Triage", fields: [
        { key: "colour", label: "Triage category", kind: "choice", say: [], options: [{ label: "Red: immediate", say: ["red", "immediate", "critical", "priority one"] }, { label: "Yellow: urgent", say: ["yellow", "urgent", "priority two"] }, { label: "Green: can wait", say: ["green", "minor", "non urgent", "priority three"] }] },
        { key: "mlc", label: "Medico-legal case (MLC)", kind: "choice", say: [], options: yesNo(["mlc", "medico legal", "police case", "accident case", "assault"], ["not mlc", "non mlc", "no mlc"]) },
        text("complaint", "Complaint / mechanism", ["c/o", "complaint", "rta", "road accident", "fall from", "assault", "burn", "poison", "brought with"]),
      ] },
      { title: "Primary survey (ABCDE)", fields: [text("airway", "A: Airway", ["airway", "patent", "obstructed"]), text("breathing", "B: Breathing", ["breathing", "air entry", "breath sounds"]), text("circulation", "C: Circulation", ["circulation", "bleeding", "capillary refill", "crt"]), text("disability", "D: Disability", ["gcs", "pupils", "disability", "conscious"]), text("exposure", "E: Exposure", ["injury", "injuries", "wound", "fracture", "exposure", "burns"])] },
      vitals,
      { title: "Done", fields: [text("treatment", "First treatment", ["given", "started", "applied", "splint", "oxygen", "iv line", "dressing"]), f.informed, f.remarks] },
    ],
  },
  {
    id: "icu_flow", title: "ICU flow sheet (hourly)", forTypes: ["critical"],
    purpose: "Hourly ICU entry: vitals, ventilator, ABG, drips, GCS, lines, fluid balance.",
    sections: [
      vitals,
      { title: "Ventilator", fields: [text("vent_mode", "Mode", ["mode", "vc", "pc", "simv", "cpap", "bipap", "niv", "t-piece", "ventilator"]), num("fio2", "FiO2", "%", ["fio2", "fi o2"], 21, 100), num("peep", "PEEP", "cmH2O", ["peep"], 0, 30), num("tv", "Tidal volume", "ml", ["tidal volume", "tv"], 50, 1500)] },
      { title: "ABG", fields: [num("ph", "pH", "", ["ph"], 6.5, 8), num("pco2", "pCO2", "mmHg", ["pco2", "p co2"], 10, 150), num("po2", "pO2", "mmHg", ["po2", "p o2"], 20, 600), num("lactate", "Lactate", "mmol/L", ["lactate"], 0, 30)] },
      { title: "Drips and lines", fields: [text("drips", "Infusions (drug and rate)", ["noradrenaline", "norad", "adrenaline", "dopamine", "dobutamine", "vasopressin", "insulin infusion", "midazolam", "fentanyl", "ml per hour", "ml/hr", "mcg"]), text("lines", "Central / arterial line care", ["central line", "cvc", "arterial line", "art line", "dressing", "site clean"])] },
      { title: "Neuro and fluids", fields: [num("gcs", "GCS total", "/15", ["gcs"], 3, 15), f.urine, num("balance", "Cumulative balance (if said)", "ml", ["cumulative balance", "balance"], -20000, 20000)] },
      end,
    ],
  },
  {
    id: "labour", title: "Labour observation (partograph entries)", forTypes: ["maternity"],
    purpose: "Labour round: foetal heart, contractions, cervix, liquor, mother's vitals.",
    sections: [
      { title: "Baby", fields: [num("fhr", "Foetal heart rate", "/min", ["fhr", "fhs", "foetal heart", "fetal heart", "baby heart"], 50, 220), text("liquor", "Liquor", ["liquor", "clear", "meconium", "membranes", "intact", "ruptured"])] },
      { title: "Labour", fields: [num("dilation", "Cervical dilatation", "cm", ["dilatation", "dilation", "os", "cervix"], 0, 10), text("contractions", "Contractions (per 10 min, seconds)", ["contraction", "contractions", "per 10 minutes", "seconds", "pains"]), text("descent", "Head descent / station", ["station", "descent", "fifths", "head"]), text("oxytocin", "Oxytocin / drugs", ["oxytocin", "pitocin", "drip", "units"])] },
      { title: "Mother", fields: [f.pulse, f.bp, f.temp, f.urine] },
      end,
    ],
  },
  {
    id: "newborn", title: "Newborn assessment", forTypes: ["newborn", "maternity", "child"],
    purpose: "Baby check: APGAR, weight, temperature, feeding, cord, urine and stool, jaundice.",
    sections: [
      { title: "Birth", fields: [num("apgar1", "APGAR at 1 min", "/10", ["apgar at 1", "apgar 1 minute", "one minute apgar", "apgar"], 0, 10), num("apgar5", "APGAR at 5 min", "/10", ["apgar at 5", "apgar 5 minute", "five minute apgar"], 0, 10), num("weight", "Birth weight", "kg", ["birth weight", "weight", "wazan"], 0.3, 6)] },
      { title: "Now", fields: [f.temp, num("hr", "Heart rate", "/min", ["heart rate", "hr", "pulse"], 60, 250), num("rr", "Breathing rate", "/min", ["respiratory rate", "rr", "breathing"], 10, 120), text("feeding", "Feeding", ["breast", "feed", "latch", "sucking"]), text("cord", "Cord", ["cord", "umbilical"]), text("output", "Urine and stool passed", ["urine passed", "passed urine", "stool passed", "meconium passed", "passed stool"]), text("jaundice", "Jaundice / colour", ["jaundice", "yellow", "pink", "pale", "blue", "cyanosis"])] },
      end,
    ],
  },
  {
    id: "dialysis", title: "Haemodialysis monitoring", forTypes: ["dialysis"],
    purpose: "Dialysis session: weights, access, blood flow, UF goal, vitals and problems.",
    sections: [
      { title: "Session", fields: [num("pre_weight", "Weight before", "kg", ["pre weight", "pre dialysis weight", "weight before"], 10, 250), num("post_weight", "Weight after", "kg", ["post weight", "post dialysis weight", "weight after"], 10, 250), num("uf", "UF goal / removed", "ml", ["uf", "ultrafiltration", "fluid removed"], 0, 8000), num("qb", "Blood flow rate", "ml/min", ["blood flow", "qb", "pump speed"], 50, 500), text("access", "Access (fistula / catheter)", ["fistula", "av fistula", "avf", "catheter", "permcath", "jugular", "femoral", "thrill", "bruit"]), text("heparin", "Heparin", ["heparin", "units", "heparin free"])] },
      { title: "Vitals", fields: [f.bp, f.pulse, f.temp, f.spo2] },
      { title: "Problems", fields: [text("problems", "Problems during dialysis", ["cramps", "hypotension", "low bp", "vomiting", "chills", "clotting", "headache"]), f.remarks] },
    ],
  },
  {
    id: "chemo", title: "Chemotherapy administration", forTypes: ["oncology"],
    purpose: "Chemo given: drug, dose, verification, line, rate, premedication, extravasation watch.",
    sections: [
      { title: "Drug", fields: [text("drug", "Drug, dose and cycle", ["cycle", "mg", "cisplatin", "carboplatin", "paclitaxel", "doxorubicin", "cyclophosphamide", "5-fu", "chemo"]), text("check", "Two-nurse check", ["double checked", "two nurse", "verified", "cross checked"]), text("premed", "Premedication", ["premedication", "ondansetron", "dexamethasone", "pre med", "premed"]), text("line", "Line and rate", ["picc", "port", "chemoport", "cannula", "rate", "over", "hours"])] },
      { title: "Watch", fields: [{ key: "extravasation", label: "Extravasation", kind: "choice", say: [], options: [{ label: "None", say: ["no extravasation", "site fine", "no swelling at site", "site healthy"] }, { label: "Suspected: stopped and told doctor", say: ["extravasation", "swelling at site", "leak", "burning at site"] }] }, text("reaction", "Reactions", ["reaction", "rash", "flushing", "breathless", "chills", "vomiting"])] },
      vitals,
      end,
    ],
  },
  {
    id: "discharge_note", title: "Discharge / transfer nursing note", forTypes: "all",
    purpose: "Leaving the ward: condition, lines removed, medicines and teaching given, handed to whom.",
    sections: [
      { title: "Leaving", fields: [
        { key: "type", label: "Type", kind: "choice", say: [], options: [{ label: "Discharge home", say: ["discharged", "discharge home", "going home", "sent home"] }, { label: "Transfer", say: ["transferred", "shifted to", "transfer to", "moved to"] }, { label: "LAMA / DAMA", say: ["lama", "dama", "against medical advice"] }] },
        text("condition", "Condition at discharge", ["stable", "condition", "afebrile", "ambulatory", "walking", "comfortable"]),
        text("lines", "Lines and drains removed", ["cannula removed", "catheter removed", "drain removed", "lines removed", "removed"]),
        text("meds", "Medicines handed over", ["medicines", "medications", "prescription", "discharge medicines"]),
        text("teaching", "Teaching given (education)", ["explained", "educated", "taught", "teaching", "advised", "counselled", "counseled"]),
        text("handed", "Handed over to", ["handed over to", "relative", "attendant", "son", "daughter", "husband", "wife", "ambulance"]),
      ] },
      vitals,
      end,
    ],
  },
];

export function templateById(id: string): Template | null {
  return TEMPLATES.find((t) => t.id === id) ?? null;
}

export function allFields(t: Template): Field[] {
  const seen = new Set<string>();
  return t.sections.flatMap((s) => s.fields).filter((x) => (seen.has(x.key) ? false : (seen.add(x.key), true)));
}

/** Templates that fit a patient type, the best fits first. */
export function templatesFor(type: PatientType): Template[] {
  return [...TEMPLATES].sort((a, b) => Number(a.forTypes === "all" ? 1 : !a.forTypes.includes(type) ? 2 : 0) - Number(b.forTypes === "all" ? 1 : !b.forTypes.includes(type) ? 2 : 0));
}

/** Best guess of the patient type from the procedure and conditions. The nurse can change it. */
export function guessPatientType(procedure: string, conditions: string[] = []): PatientType {
  const t = `${procedure} ${conditions.join(" ")}`.toLowerCase();
  if (/dialysis|ckd|renal failure|kidney/.test(t)) return "dialysis";
  if (/cancer|chemo|oncolog|carcinoma|tumou?r|lymphoma|leukemia/.test(t)) return "oncology";
  if (/newborn|neonat/.test(t)) return "newborn";
  if (/c-?section|lscs|deliver|pregnan|post ?natal|matern|labou?r/.test(t)) return "maternity";
  if (/dengue|fever|malaria|typhoid|sepsis|infection/.test(t)) return "fever";
  if (/ectomy|surgery|operation|post ?op|fracture|lap|repair|plasty/.test(t)) return "surgical";
  if (/cardiac|heart|mi\b|angina|cabg|angioplasty|chest pain/.test(t)) return "cardiac";
  if (/diabet|dm\b|sugar/.test(t)) return "diabetes";
  if (/child|paed|pediatric|infant|newborn/.test(t)) return "child";
  return "general";
}

/** Short patient ID shown to staff (last 8 characters of the record id). */
export const patientShortId = (id: string) => id.replace(/-/g, "").slice(-8).toUpperCase();
