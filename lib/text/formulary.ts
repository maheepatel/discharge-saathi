import type { PlanFields } from "@/lib/ai/schemas";
import { allergyWarnings, doseInMg, doseWarnings, type DoseWarning } from "@/lib/text/dose-guard";
import { doseCode } from "@/lib/text/dose-code";

// A small Indian formulary: common brands and combination tablets mapped to
// their salts, so code (never the AI) catches the everyday ward slips that a
// name-by-name check misses:
//   - the same salt twice (Dolo 650 + Combiflam = two paracetamols),
//   - two painkillers of the NSAID group together (Zerodol-P + Voveran),
//   - an NSAID or aspirin on a dengue discharge (bleeding), or with kidney disease,
//   - an antibiotic, steroid or antimalarial with no number of days,
//   - thyroxine written in mg instead of mcg (1000x).
// It raises warnings the nurse must confirm; it never changes the plan.
// ⚠️ A pharmacist must review this table before real use. About 60 brands, not all.

type Salt =
  | "paracetamol" | "ibuprofen" | "diclofenac" | "aceclofenac" | "nimesulide" | "mefenamic acid" | "aspirin" | "naproxen" | "ketorolac" | "etoricoxib"
  | "tramadol" | "amoxicillin" | "clavulanate" | "azithromycin" | "cefixime" | "cefuroxime" | "cefpodoxime" | "ciprofloxacin" | "levofloxacin" | "ofloxacin"
  | "metronidazole" | "doxycycline" | "linezolid" | "nitrofurantoin" | "prednisolone" | "methylprednisolone" | "dexamethasone" | "artemether" | "lumefantrine" | "chloroquine" | "primaquine"
  | "pantoprazole" | "domperidone" | "rabeprazole" | "omeprazole" | "ondansetron" | "clopidogrel" | "levothyroxine" | "metformin" | "glimepiride"
  | "montelukast" | "levocetirizine" | "cetirizine" | "phenylephrine" | "chlorpheniramine" | "serratiopeptidase" | "dicyclomine" | "caffeine" | "propyphenazone";

const NSAID: ReadonlySet<Salt> = new Set(["ibuprofen", "diclofenac", "aceclofenac", "nimesulide", "mefenamic acid", "aspirin", "naproxen", "ketorolac", "etoricoxib"]);
const BLEEDING: ReadonlySet<Salt> = new Set([...NSAID, "clopidogrel"]);
const FINITE: ReadonlySet<Salt> = new Set([
  "amoxicillin", "azithromycin", "cefixime", "cefuroxime", "cefpodoxime", "ciprofloxacin", "levofloxacin", "ofloxacin", "metronidazole", "doxycycline", "linezolid", "nitrofurantoin",
  "prednisolone", "methylprednisolone", "dexamethasone", "artemether", "lumefantrine", "chloroquine", "primaquine",
]);
const KIND: Partial<Record<Salt, string>> = {};
for (const s of FINITE) KIND[s] = /pred|dexa/.test(s) ? "steroid" : /artem|lumef|chloro|primaq/.test(s) ? "antimalarial" : "antibiotic";

// Brand (or generic) name → salts. Checked in order; first match wins.
const TABLE: Array<[RegExp, Salt[]]> = [
  [/combiflam|ibugesic plus|flexon/i, ["ibuprofen", "paracetamol"]],
  [/zerodol[\s-]*sp|hifenac[\s-]*sp|acenac[\s-]*sp/i, ["aceclofenac", "paracetamol", "serratiopeptidase"]],
  [/zerodol[\s-]*p|hifenac[\s-]*p|acenac[\s-]*p|aceclo[\s-]*plus/i, ["aceclofenac", "paracetamol"]],
  [/zerodol|hifenac|acenac|aceclofenac/i, ["aceclofenac"]],
  [/\bsumo\b|nise[\s-]*p|nimulid[\s-]*p/i, ["nimesulide", "paracetamol"]],
  [/\bnise\b|nimulid|nimesulide/i, ["nimesulide"]],
  [/ultracet|tramadol.*paracetamol|tramacip/i, ["tramadol", "paracetamol"]],
  [/saridon/i, ["paracetamol", "propyphenazone", "caffeine"]],
  [/sinarest|cheston|wikoryl|vicks action/i, ["paracetamol", "phenylephrine", "chlorpheniramine"]],
  [/meftal[\s-]*spas|cyclopam/i, ["mefenamic acid", "dicyclomine"]],
  [/meftal|mefenamic|ponstan/i, ["mefenamic acid"]],
  [/dolo|crocin|calpol|pacimol|p[\s-]?650|metacin|paracetamol|acetaminophen|\bpcm\b|febrex/i, ["paracetamol"]],
  [/brufen|ibugesic|ibuprofen/i, ["ibuprofen"]],
  [/voveran|dynapar|diclofenac|reactin/i, ["diclofenac"]],
  [/ecosprin|disprin|aspirin|loprin/i, ["aspirin"]],
  [/naprosyn|naproxen/i, ["naproxen"]],
  [/ketorol|toradol|ketorolac/i, ["ketorolac"]],
  [/etoshine|nucoxia|etoricoxib/i, ["etoricoxib"]],
  [/tramadol|ultram|contramal/i, ["tramadol"]],
  [/augmentin|moxikind[\s-]*cv|clavam|amoxyclav|moxclav|co[\s-]?amoxiclav/i, ["amoxicillin", "clavulanate"]],
  [/novamox|mox\b|moxikind|amoxicillin|amoxycillin|\bamox\b/i, ["amoxicillin"]],
  [/azithral|azee|zithromax|azithromycin|aziwok/i, ["azithromycin"]],
  [/taxim[\s-]*o|zifi|cefixime|mahacef|topcef/i, ["cefixime"]],
  [/ceftum|zinnat|cefuroxime|altacef/i, ["cefuroxime"]],
  [/cepodem|cefpodoxime|monocef[\s-]*o/i, ["cefpodoxime"]],
  [/cifran|ciplox|ciprofloxacin/i, ["ciprofloxacin"]],
  [/levoflox|glevo|levomac|levofloxacin|tavanic/i, ["levofloxacin"]],
  [/zenflox|oflox|ofloxacin/i, ["ofloxacin"]],
  [/flagyl|metrogyl|metronidazole/i, ["metronidazole"]],
  [/doxy|doxycycline|microdox/i, ["doxycycline"]],
  [/linid|lizolid|linezolid/i, ["linezolid"]],
  [/martifur|niftran|nitrofurantoin/i, ["nitrofurantoin"]],
  [/wysolone|omnacortil|prednisolone/i, ["prednisolone"]],
  [/medrol|methylprednisolone/i, ["methylprednisolone"]],
  [/dexona|decadron|dexamethasone/i, ["dexamethasone"]],
  [/coartem|lumerax|artemether/i, ["artemether", "lumefantrine"]],
  [/lariago|resochin|chloroquine/i, ["chloroquine"]],
  [/primaquine/i, ["primaquine"]],
  [/pan[\s-]*d\b|pantocid[\s-]*d|pantop[\s-]*d/i, ["pantoprazole", "domperidone"]],
  [/pantocid|pantop|\bpan\b|pantoprazole/i, ["pantoprazole"]],
  [/razo[\s-]*d|rabekind[\s-]*d/i, ["rabeprazole", "domperidone"]],
  [/razo|rablet|rabeprazole/i, ["rabeprazole"]],
  [/omez|omeprazole/i, ["omeprazole"]],
  [/domstal|domperidone/i, ["domperidone"]],
  [/emeset|ondem|vomikind|ondansetron/i, ["ondansetron"]],
  [/clopilet|plavix|clopidogrel|deplatt/i, ["clopidogrel"]],
  [/thyronorm|eltroxin|thyrox|levothyroxine|thyroxine/i, ["levothyroxine"]],
  [/glycomet|gluconorm|metformin/i, ["metformin"]],
  [/amaryl|glimy|glimepiride/i, ["glimepiride"]],
  [/montair[\s-]*lc|montek[\s-]*lc|telekast[\s-]*l/i, ["montelukast", "levocetirizine"]],
  [/montair|montek|montelukast/i, ["montelukast"]],
  [/levocet|xyzal|levocetirizine/i, ["levocetirizine"]],
  [/cetzine|okacet|cetirizine/i, ["cetirizine"]],
];

/** The salts in one medicine line ("Zerodol-P" → aceclofenac + paracetamol). Empty when unknown. */
export function saltsOf(name: string): Salt[] {
  return TABLE.find(([re]) => re.test(name))?.[1] ?? [];
}

type Med = PlanFields["medicines"][number];
const isSos = (m: Med) => doseCode(m.frequency).code === "SOS";

function hasWord(text: string, re: RegExp): boolean {
  return re.test(text);
}

/** Formulary checks for the whole plan. `context` = diagnosis words (notes, conditions, raw dictation). */
export function formularyWarnings(medicines: readonly Med[], context: string): DoseWarning[] {
  const out: DoseWarning[] = [];
  const salts = medicines.map((m) => saltsOf(m.name));
  const dengue = hasWord(context, /dengue|डेंगू|டெங்கு|ಡೆಂಗ್ಯೂ|low platelet|thrombocytopenia/i);
  const kidney = hasWord(context, /\bckd\b|kidney|renal|creatinine|nephro|dialysis/i);
  const pregnant = hasWord(context, /pregnan|antenatal|gestation|गर्भ/i);

  // Same salt in two lines.
  const seen = new Map<Salt, number>();
  salts.forEach((list, index) => {
    for (const s of list) {
      const first = seen.get(s);
      if (first === undefined) seen.set(s, index);
      else
        out.push({
          index,
          name: medicines[index]!.name,
          message: `Contains ${s}, which is also in ${medicines[first]!.name}. Two ${s} medicines add up: check the total daily dose.`,
        });
    }
  });

  // Two different NSAIDs.
  const nsaidLines = salts.map((list, i) => ({ i, n: list.filter((s) => NSAID.has(s) && s !== "aspirin") })).filter((x) => x.n.length);
  const distinct = new Set(nsaidLines.flatMap((x) => x.n));
  if (distinct.size > 1) {
    const [a, b] = nsaidLines;
    if (a && b) out.push({ index: b.i, name: medicines[b.i]!.name, message: `Two painkillers of the NSAID group (${[...distinct].join(" + ")}) with ${medicines[a.i]!.name}: stomach bleeding and kidney risk. Keep one.` });
  }

  salts.forEach((list, index) => {
    const m = medicines[index]!;
    const add = (message: string) => out.push({ index, name: m.name, message });
    const bleed = list.filter((s) => BLEEDING.has(s));
    if (dengue && bleed.length) add(`${bleed.join(" + ")} on a dengue discharge raises bleeding risk. Paracetamol only, unless the doctor confirms.`);
    else if (kidney && list.some((s) => NSAID.has(s) && s !== "aspirin")) add(`An NSAID with kidney disease can worsen kidney function. Check with the doctor.`);
    else if (pregnant && list.some((s) => NSAID.has(s) && s !== "aspirin")) add(`An NSAID in pregnancy needs the doctor's confirmation (avoid after 20 weeks).`);

    const finite = list.find((s) => FINITE.has(s));
    if (finite && !m.days && !isSos(m)) add(`${KIND[finite] ?? "This"} with no number of days: the family may keep buying it. Add how many days.`);

    if (list.includes("levothyroxine")) {
      const d = doseInMg(m.dose);
      if (d && d.unit !== "mcg" && d.mg >= 1) add(`Thyroxine is written in mcg (25-200 mcg). "${m.dose}" is 1000x that: did the doctor say ${d.mg} mcg?`);
    }
  });
  return out;
}

/** Every code check on a plan, in one list: allergy (brand-aware), dose ranges, formulary. */
export function planSafetyWarnings(fields: PlanFields, rawText?: string | null): DoseWarning[] {
  const context = [fields.notes ?? "", ...(fields.conditions ?? []), ...fields.warningSigns, rawText ?? ""].join(" \n ");
  // Allergy and dose checks see the salts too ("Moxikind-CV" → amoxicillin).
  const withSalts = fields.medicines.map((m) => {
    const s = saltsOf(m.name);
    return s.length ? { ...m, name: `${m.name} (${s.join(" + ")})` } : m;
  });
  const named = (ws: DoseWarning[]) => ws.map((w) => ({ ...w, name: fields.medicines[w.index]?.name ?? w.name }));
  const all = [
    ...named(allergyWarnings(withSalts, fields.allergies)),
    ...doseWarnings(fields.medicines),
    ...formularyWarnings(fields.medicines, context),
  ];
  // One line per message.
  const seen = new Set<string>();
  return all.filter((w) => {
    const k = `${w.index}|${w.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
