import { describe, expect, it } from "vitest";
import { extractPatientDetails } from "@/lib/intake/patient-details";

const name = (s: string) => extractPatientDetails(s, "2026-12-13").displayName;

describe("patient name from dictation", () => {
  it.each([
    ["Discharge summary. Patient name Lakshmi Devi, WhatsApp 98765 43210, family speaks Kannada.", "Lakshmi Devi"],
    ["discharge summary patient name lakshmi devi whatsapp 98765 43210 family speaks kannada", "Lakshmi Devi"],
    ["Discharge summary. Patient name is lakshmi devi. WhatsApp 9876543210.", "Lakshmi Devi"],
    ["Patient Lakshmi Devi, 42 year old female, WhatsApp 98765 43210.", "Lakshmi Devi"],
    ["This is Ramesh Kumar, 45 year old male, discharged today after dengue.", "Ramesh Kumar"],
    ["Discharge summary for Ramesh Kumar. Dengue fever.", "Ramesh Kumar"],
    ["Patient's name: Ramesh Kumar.", "Ramesh Kumar"],
    ["Name Ramesh Kumar 45 years male", "Ramesh Kumar"],
    ["Ramesh Kumar, 45 year old male, dengue.", "Ramesh Kumar"],
    ["The patient's name is Asha K. WhatsApp 98765 43210.", "Asha K."],
    ["Patient name, Lakshmi Devi. WhatsApp number 98765 43210.", "Lakshmi Devi"],
    ["Summary of medicines: Dolo 650. Patient Ravi Shankar, WhatsApp 98765 43210.", "Ravi Shankar"],
    ["The patient is named Meena. Family speaks Tamil.", "Meena"],
    ["Smt. sunita sharma, discharged today", "Sunita Sharma"],
    ["Name of medicine Dolo. Patient name Arjun.", "Arjun"],
  ])("%s", (text, want) => expect(name(text)).toBe(want));

  it.each([
    "Discharge summary. Patient was admitted with dengue fever. Tab Dolo 650.",
    "Patient's family speaks Hindi. Diagnosis dengue.",
  ])("finds no name in %s", (text) => expect(name(text)).toBeUndefined());
});
