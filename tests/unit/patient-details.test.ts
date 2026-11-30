import { describe, expect, it } from "vitest";
import { extractPatientDetails } from "@/lib/intake/patient-details";

const TODAY = "2026-11-30";

describe("extractPatientDetails (fills the form from dictation)", () => {
  it("reads a typical Wispr dictation", () => {
    const d = extractPatientDetails(
      "Patient name Asha K, WhatsApp 98765 43210, family speaks Hindi, discharged today. LSCS on 28 Nov. Tab Paracetamol 500 mg TDS.",
      TODAY,
    );
    expect(d).toEqual({ displayName: "Asha K", phone: "+919876543210", language: "hi-IN", dischargeDate: TODAY });
  });

  it("reads Mrs/Smt names and stops at the comma", () => {
    expect(extractPatientDetails("Mrs Asha K., 28 years, LSCS.", TODAY).displayName).toBe("Asha K.");
    expect(extractPatientDetails("Smt Lakshmi Devi, age 30", TODAY).displayName).toBe("Lakshmi Devi");
  });

  it.each([
    ["Discharge date 2026-11-29.", "2026-11-29"],
    ["Discharged on 29/11/2026.", "2026-11-29"],
    ["discharge on 29-11-2026", "2026-11-29"],
    ["Discharged on 29 Nov 2026", "2026-11-29"],
    ["discharged 29th November", "2026-11-29"],
    ["Discharge tomorrow", "2026-12-01"],
    ["Discharge today", TODAY],
  ])("discharge date from %s", (text, date) => {
    expect(extractPatientDetails(text, TODAY).dischargeDate).toBe(date);
  });

  it("does not take the surgery date as the discharge date", () => {
    expect(extractPatientDetails("LSCS on 2026-11-28 under spinal.", TODAY).dischargeDate).toBeUndefined();
  });

  it.each([
    ["Phone +91 98765-43210", "+919876543210"],
    ["mobile 09876543210", "+919876543210"],
    ["contact number is 9876543210", "+919876543210"],
  ])("phone from %s", (text, phone) => {
    expect(extractPatientDetails(text, TODAY).phone).toBe(phone);
  });

  it("never takes an Aadhaar number or a dose as the phone", () => {
    expect(extractPatientDetails("Aadhaar 2345 6789 0123. Iron 100 mg.", TODAY).phone).toBeUndefined();
  });

  it.each([
    ["Family speaks Tamil", "ta-IN"],
    ["Kannada speaking family", "kn-IN"],
    ["preferred language English", "en-IN"],
  ])("language from %s", (text, lang) => {
    expect(extractPatientDetails(text, TODAY).language).toBe(lang);
  });

  it("ignores a language word with no language context", () => {
    expect(extractPatientDetails("Doctor wrote the English summary.", TODAY).language).toBeUndefined();
  });

  it("returns nothing for text without details", () => {
    expect(extractPatientDetails("Paracetamol 500 mg TDS x 5 days.", TODAY)).toEqual({});
  });

  it("reads a name spoken first, before the phone", () => {
    const d = extractPatientDetails("Priya Sharma, phone 98765 43210, Hindi, discharged today after C-section.", "2026-11-30");
    expect(d.displayName).toBe("Priya Sharma");
    expect(extractPatientDetails("Post LSCS, 98765 43210", "2026-11-30").displayName).toBeUndefined();
    expect(extractPatientDetails("Paracetamol Twice, daily for five days", "2026-11-30").displayName).toBeUndefined();
  });
});
