import { describe, expect, it } from "vitest";
import { genericsIn, matchPlan, parsePhotoRead, photoAnswer, photoIntent, type PhotoRead } from "@/lib/vision/medicine-photo";

const fields = {
  procedure: "other", dischargeDate: "2026-12-10", woundCare: [], warningSigns: [], activity: [], followUpDate: null, followUpWith: null, notes: null, uncertain: [],
  medicines: [
    { name: "Paracetamol", dose: "500 mg", frequency: "1-0-1 after food", days: 5 },
    { name: "Pantoprazole", dose: "40 mg", frequency: "once a day before breakfast", days: 5 },
    { name: "Amoxicillin + Clavulanate", dose: "625 mg", frequency: "1-0-1", days: 5 },
  ],
} as never;
const read = (p: Partial<PhotoRead>): PhotoRead => ({ is_medicine: true, kind: "strip", names: [], strengths: [], readable: true, ...p });
const sched = (i: number) => `Schedule ${i}.`;

describe("medicine photo", () => {
  it("parses the model's JSON even inside fences", () => {
    expect(parsePhotoRead('```json\n{"is_medicine":true,"kind":"strip","names":["Dolo 650"],"strengths":["650 mg"],"readable":true}\n```')?.names).toEqual(["Dolo 650"]);
    expect(parsePhotoRead("no json here")).toBeNull();
  });
  it("maps Indian brands to generics and tolerates one OCR letter", () => {
    expect(genericsIn("DOLO-650 tablets")).toContain("paracetamol");
    expect(genericsIn("Pantoprazoie 40")).toContain("pantoprazole");
    expect(genericsIn("Augmentin 625 Duo")).toContain("amoxicillin");
  });
  it("matches a brand photo to the plan medicine", () => {
    expect(matchPlan("Dolo 650", fields)).toEqual([0]);
    expect(matchPlan("Pan 40", fields)).toEqual([1]);
    expect(matchPlan("AUGMENTIN 625", fields)).toEqual([2]);
  });
  it("answers from the plan with schedule and use", () => {
    const a = photoAnswer(read({ names: ["Dolo 650"] }), "", fields, "ye kaunsi tablet hai", sched);
    expect(a.outcome).toBe("matched");
    expect(a.english).toContain("This is Paracetamol 500 mg");
    expect(a.english).toContain("Schedule 0.");
    expect(a.english).toContain("fever and pain");
  });
  it("answers which one is for fever", () => {
    const a = photoAnswer(read({ names: ["Dolo 650", "Pantocid 40"] }), "", fields, "isme bukhar ki goli kaunsi hai", sched);
    expect(a.english).toContain("For fever: Paracetamol.");
  });
  it("warns about a medicine not on the list", () => {
    const a = photoAnswer(read({ names: ["Combiflam"] }), "", fields, "", sched);
    expect(a.outcome).toBe("not_in_plan");
    expect(a.english).toContain("NOT on your hospital's medicine list");
  });
  it("never identifies a loose tablet by its look", () => {
    expect(photoAnswer(read({ kind: "loose_tablet", readable: false }), "", fields, "", sched).outcome).toBe("loose");
  });
  it("asks for a clearer photo when nothing is readable", () => {
    expect(photoAnswer(read({ readable: false }), "", fields, "", sched).outcome).toBe("unreadable");
    expect(photoAnswer(read({ is_medicine: false, kind: "other", readable: false }), "", fields, "", sched).outcome).toBe("not_medicine");
  });
  it("uses Sarvam Vision text when the chat read no names", () => {
    expect(photoAnswer(read({}), "PANTOPRAZOLE GASTRO-RESISTANT TABLETS IP 40 mg", fields, "", sched).outcome).toBe("matched");
  });
  it("reads the question in the caption", () => {
    expect(photoIntent("fever ki tablet")).toBe("fever");
    expect(photoIntent("ye kis liye hai")).toBe("use");
    expect(photoIntent("")).toBe("identify");
  });
});
