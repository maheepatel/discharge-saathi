import { z } from "zod";
import type { PlanFields } from "@/lib/ai/schemas";

// A family sends a photo of a tablet strip, bottle or box on WhatsApp and asks
// "which tablet is this?", "what is it for?", "which one is for fever?".
//
// Sarvam reads the photo (lib/vision/sarvam-image.ts). Everything here is code:
// what was read is matched against the nurse-approved medicine list, and the
// answer is built only from that list plus a short fixed table of plain-word
// uses. The model never gives medical advice and never decides what to take.
// A loose tablet with no printed name is never "identified" from its look.

export const PhotoReadSchema = z.object({
  is_medicine: z.boolean().catch(false),
  kind: z.enum(["strip", "bottle", "box", "loose_tablet", "prescription", "other"]).catch("other"),
  names: z.array(z.string().max(80)).max(12).catch([]),
  strengths: z.array(z.string().max(40)).max(12).catch([]),
  readable: z.boolean().catch(false),
});
export type PhotoRead = z.infer<typeof PhotoReadSchema>;

/** The model's reply as JSON (it may wrap it in ``` fences or add words around it). */
export function parsePhotoRead(text: string): PhotoRead | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try {
    const r = PhotoReadSchema.safeParse(JSON.parse(m[0]));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export const PHOTO_PROMPT = `You look at one photo sent by a patient's family. Report ONLY what is printed and visible. Do not guess a medicine from the colour or shape of a tablet.
Reply with JSON only, no other words:
{"is_medicine": true|false, "kind": "strip"|"bottle"|"box"|"loose_tablet"|"prescription"|"other", "names": ["every medicine name printed: brand and generic, as written"], "strengths": ["e.g. 500 mg"], "readable": true|false}
If no name can be read, use "names": [] and "readable": false.`;

// Common brands → generic (Indian market), and plain-word uses. Small on
// purpose: an unknown medicine simply gets no "used for" line.
const BRANDS: Record<string, string> = {
  dolo: "paracetamol", crocin: "paracetamol", calpol: "paracetamol", pacimol: "paracetamol", pcm: "paracetamol", sumo: "paracetamol",
  combiflam: "ibuprofen", brufen: "ibuprofen", zerodol: "aceclofenac", hifenac: "aceclofenac", voveran: "diclofenac",
  pan: "pantoprazole", pantocid: "pantoprazole", pantop: "pantoprazole", omez: "omeprazole", razo: "rabeprazole", rablet: "rabeprazole",
  emeset: "ondansetron", ondem: "ondansetron", vomikind: "ondansetron", domstal: "domperidone",
  augmentin: "amoxicillin", moxclav: "amoxicillin", mox: "amoxicillin", novamox: "amoxicillin", taxim: "cefixime", zifi: "cefixime",
  azee: "azithromycin", azithral: "azithromycin", metrogyl: "metronidazole", flagyl: "metronidazole", ciplox: "ciprofloxacin", zanocin: "ofloxacin",
  glycomet: "metformin", amaryl: "glimepiride", telma: "telmisartan", amlong: "amlodipine", stamlo: "amlodipine", losar: "losartan",
  atorva: "atorvastatin", ecosprin: "aspirin", clopilet: "clopidogrel", cetzine: "cetirizine", levocet: "levocetirizine",
  shelcal: "calcium", ultracet: "tramadol", duphalac: "lactulose", electral: "ors", orofer: "iron", livogen: "iron",
};
const USES: Record<string, string> = {
  paracetamol: "fever and pain",
  ibuprofen: "pain and swelling", aceclofenac: "pain and swelling", diclofenac: "pain and swelling",
  pantoprazole: "acidity, to protect the stomach", omeprazole: "acidity, to protect the stomach", rabeprazole: "acidity, to protect the stomach",
  ondansetron: "vomiting and nausea", domperidone: "vomiting and nausea",
  amoxicillin: "infection (antibiotic: finish the whole course)", cefixime: "infection (antibiotic: finish the whole course)", cefuroxime: "infection (antibiotic: finish the whole course)",
  azithromycin: "infection (antibiotic: finish the whole course)", metronidazole: "infection (antibiotic: finish the whole course)",
  ciprofloxacin: "infection (antibiotic: finish the whole course)", ofloxacin: "infection (antibiotic: finish the whole course)",
  metformin: "diabetes (blood sugar)", glimepiride: "diabetes (blood sugar)",
  telmisartan: "blood pressure", amlodipine: "blood pressure", losartan: "blood pressure",
  atorvastatin: "cholesterol", aspirin: "thinning the blood for the heart", clopidogrel: "thinning the blood for the heart",
  cetirizine: "allergy", levocetirizine: "allergy", calcium: "calcium for bones", tramadol: "strong pain",
  lactulose: "constipation", ors: "body water and salts", iron: "iron for the blood",
};

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const words = (s: string) => letters(s).split(" ").filter((w) => w.length >= 3);

function close(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 6 || b.length < 6 || Math.abs(a.length - b.length) > 1) return false;
  // One letter off (OCR noise: "paracetamoI", "pantoprazoie").
  let i = 0, j = 0, edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Generic names a text mentions (brands mapped to generics). */
export function genericsIn(text: string): string[] {
  const out = new Set<string>();
  for (const w of words(text)) {
    if (BRANDS[w]) out.add(BRANDS[w]);
    for (const g of Object.keys(USES)) if (close(w, g)) out.add(g);
  }
  return [...out];
}

export function medicineUse(name: string): string | null {
  for (const g of genericsIn(name)) if (USES[g]) return USES[g];
  return null;
}

/** Plan medicines that the photo shows: by the plan's own name words, or the same generic. */
export function matchPlan(read: string, fields: PlanFields): number[] {
  const seen = words(read);
  const generics = new Set(genericsIn(read));
  return fields.medicines.flatMap((m, i) => {
    const mine = words(m.name).filter((w) => w.length >= 4 && !/^(tab|tablet|cap|capsule|syrup|inj|mg|ml)$/.test(w));
    const byName = mine.some((w) => seen.some((s) => close(s, w) || (w.length >= 5 && s.startsWith(w))));
    const byGeneric = genericsIn(m.name).some((g) => generics.has(g));
    return byName || byGeneric ? [i] : [];
  });
}

export type PhotoIntent = "identify" | "use" | "fever" | "pain";
export function photoIntent(caption: string): PhotoIntent {
  const c = caption.toLowerCase();
  if (/fever|bukhar|बुखार|ज्वर|காய்ச்சல்|ಜ್ವರ/.test(c)) return "fever";
  if (/\bpain\b|dard|दर्द|வலி|ನೋವು/.test(c)) return "pain";
  if (/\buse\b|\bfor\b|kis liye|kisliye|kaam|kyu|kyon|किस लिए|काम|எதற்கு|ಯಾಕೆ|ಏಕೆ/.test(c)) return "use";
  return "identify";
}

export type PhotoAnswer = { english: string; outcome: "matched" | "not_in_plan" | "unreadable" | "loose" | "not_medicine" };

/**
 * The reply, in English (translated later), built from the approved plan.
 * `schedule(i)` gives the plan's own dosing lines for medicine i.
 */
export function photoAnswer(read: PhotoRead, ocrText: string, fields: PlanFields, caption: string, schedule: (i: number) => string): PhotoAnswer {
  const blob = [read.names.join(" "), read.strengths.join(" "), ocrText].join(" ");
  const intent = photoIntent(caption);
  const hits = matchPlan(blob, fields);
  const tail = "For anything else, please ask your nurse. In an emergency call 108.";

  if (!hits.length && read.kind === "loose_tablet" && !read.names.length) {
    return { outcome: "loose", english: `I cannot safely tell a loose tablet from how it looks. Please send a photo of the strip, bottle or box with the name printed on it, or show it to your nurse. ${tail}` };
  }
  if (!hits.length && !read.is_medicine && !genericsIn(blob).length && !read.names.length) {
    return { outcome: "not_medicine", english: `I could not see a medicine in this photo. Please send a clear photo of the tablet strip or box, with the name facing the camera, in good light. ${tail}` };
  }
  if (!hits.length && !read.names.length && !genericsIn(blob).length) {
    return { outcome: "unreadable", english: `I could not read the medicine name. Please send a closer photo of the strip or box in good light, with the printed name clearly visible. ${tail}` };
  }

  const lines: string[] = [];
  for (const i of hits) {
    const m = fields.medicines[i]!;
    const use = medicineUse(m.name) ?? genericsIn(blob).map((g) => USES[g]).find(Boolean) ?? null;
    lines.push(`This is ${m.name}${m.dose ? ` ${m.dose}` : ""}, from your hospital's medicine list. ${schedule(i)}${use ? ` It is used for ${use}.` : ""}`);
  }
  if (intent === "fever" || intent === "pain") {
    const want = intent === "fever" ? "fever" : "pain";
    const forIt = hits.filter((i) => (medicineUse(fields.medicines[i]!.name) ?? "").includes(want));
    lines.push(forIt.length ? `For ${want}: ${forIt.map((i) => fields.medicines[i]!.name).join(", ")}.` : `None of the medicines in this photo is listed for ${want} in your plan. Please ask your nurse before taking anything for ${want}.`);
  }

  const planGenerics = new Set(fields.medicines.flatMap((m) => genericsIn(m.name)));
  const extra = [...new Set([...read.names.map((n) => n.trim()).filter(Boolean)])].filter((n) => !matchPlan(n, fields).length && !genericsIn(n).some((g) => planGenerics.has(g)));
  if (extra.length) {
    const use = extra.map(medicineUse).find(Boolean);
    lines.push(`I can read "${extra.slice(0, 3).join(", ")}", but it is NOT on your hospital's medicine list.${use ? ` Medicines like this are usually for ${use}.` : ""} Please do not take it unless your doctor or nurse tells you to.`);
  }
  lines.push(tail);
  return { outcome: hits.length ? "matched" : "not_in_plan", english: lines.join("\n\n") };
}
