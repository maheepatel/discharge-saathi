import { describe, expect, it } from "vitest";
import { parseCsv, parseDischargeRows, MAX_ROWS } from "@/lib/intake/parse-rows";

const NOW = Date.parse("2026-11-30T12:00:00+05:30");

describe("parseCsv", () => {
  it("handles a BOM, quoted commas, escaped quotes and CRLF", () => {
    const csv = '﻿name,phone,notes\r\n"Rao, Asha",9876543210,"says ""ok"""\r\nMeena,9123456780,\r\n';
    expect(parseCsv(csv)).toEqual([
      ["name", "phone", "notes"],
      ["Rao, Asha", "9876543210", 'says "ok"'],
      ["Meena", "9123456780", ""],
    ]);
  });
  it("skips blank lines", () => {
    expect(parseCsv("a,b\n\n1,2\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("parseDischargeRows", () => {
  const header = ["Patient Name", "WhatsApp", "Language", "Discharge Date", "Procedure"];

  it("maps columns by header name, in any order and case", () => {
    const r = parseDischargeRows(
      [
        ["discharge date", "MOBILE", "name"],
        ["30/11/2026", "98765 43210", "Asha K."],
      ],
      NOW,
    );
    expect(r.rejected).toEqual([]);
    expect(r.valid).toEqual([
      { row: 2, displayName: "Asha K.", phone: "+919876543210", language: "hi-IN", dischargeDate: "2026-11-30", procedure: "c-section" },
    ]);
  });

  it("reads Excel Date cells, ISO dates and language names in any script", () => {
    const r = parseDischargeRows(
      [
        header,
        ["A", "9000000001", "Tamil", new Date(Date.UTC(2026, 10, 29)), "LSCS"],
        ["B", "9000000002", "ಕನ್ನಡ", "2026-11-28", ""],
        ["C", "9000000003", "en", "2026-11-27", "other"],
      ],
      NOW,
    );
    expect(r.rejected).toEqual([]);
    expect(r.valid.map((v) => [v.language, v.dischargeDate, v.procedure])).toEqual([
      ["ta-IN", "2026-11-29", "c-section"],
      ["kn-IN", "2026-11-28", "c-section"],
      ["en-IN", "2026-11-27", "other"],
    ]);
  });

  it("keeps good rows when one is bad, and names the column, never the value", () => {
    const r = parseDischargeRows(
      [header, ["A", "9000000001", "Hindi", "2026-11-30", ""], ["B", "12345", "Hindi", "2026-11-30", ""], ["", "9000000003", "Hindi", "2026-11-30", ""]],
      NOW,
    );
    expect(r.valid).toHaveLength(1);
    expect(r.rejected).toEqual([
      { row: 3, reason: "WhatsApp number is not a 10-digit Indian mobile" },
      { row: 4, reason: "Name is missing" },
    ]);
    expect(JSON.stringify(r.rejected)).not.toContain("12345");
  });

  it("rejects an unknown language and a date outside the window", () => {
    const r = parseDischargeRows([header, ["A", "9000000001", "French", "2026-11-30", ""], ["B", "9000000002", "Hindi", "01/01/2025", ""]], NOW);
    expect(r.rejected.map((x) => x.reason)).toEqual([
      "Language must be Hindi, Tamil, Kannada or English",
      "Discharge date must be within the last 60 days or next 7",
    ]);
  });

  it("rejects duplicates of the same phone and date inside one file", () => {
    const r = parseDischargeRows([header, ["A", "9000000001", "", "2026-11-30", ""], ["A again", "+91 90000 00001", "", "2026-11-30", ""]], NOW);
    expect(r.valid).toHaveLength(1);
    expect(r.rejected).toEqual([{ row: 3, reason: "Same phone and discharge date as row 2" }]);
  });

  it("refuses a sheet without the required columns", () => {
    expect(() => parseDischargeRows([["foo", "bar"], ["1", "2"]], NOW)).toThrow(/name, phone and discharge date/i);
  });

  it(`refuses more than ${MAX_ROWS} rows`, () => {
    const rows = [header, ...Array.from({ length: MAX_ROWS + 1 }, (_, i) => [`P${i}`, "9000000001", "", "2026-11-30", ""])];
    expect(() => parseDischargeRows(rows, NOW)).toThrow(/200/);
  });

  it("refuses spreadsheet-formula names (CSV injection)", () => {
    const r = parseDischargeRows([header, ["=HYPERLINK(1)", "9000000001", "", "2026-11-30", ""]], NOW);
    expect(r.rejected).toEqual([{ row: 2, reason: "Name can't start with =, +, - or @" }]);
  });
});
