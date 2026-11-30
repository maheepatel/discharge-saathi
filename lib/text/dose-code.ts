// Frequency text → the morning-afternoon-night code Indian prescriptions use
// (1-0-1 = morning and night). Display only: the stored plan keeps the words.

export type DoseCode = { code: string | null; food: "Before food" | "After food" | null };

export function doseCode(frequency: string | null | undefined): DoseCode {
  // Spoken codes ("one-zero-one", "one one one") read as digits.
  const f = (frequency ?? "")
    .toLowerCase()
    .replace(/\b(one|zero|nil)\b/g, (w) => (w === "one" ? "1" : "0"))
    .replace(/\b([01])[\s-]+([01])[\s-]+([01])\b/g, "$1-$2-$3");
  const food = /before\s+(food|meal|meals|breakfast|lunch|dinner)|empty stomach|\bac\b/.test(f)
    ? "Before food"
    : /after\s+(food|meal|meals|breakfast|lunch|dinner)|\bpc\b/.test(f)
      ? "After food"
      : null;

  const explicit = /\b([01])\s*-\s*([01])\s*-\s*([01])(?:\s*-\s*([01]))?\b/.exec(f);
  if (explicit) return { code: explicit.slice(1).filter(Boolean).join("-"), food };

  let code: string | null = null;
  if (/\b(sos|prn)\b|when needed|if needed|as needed/.test(f)) code = "SOS";
  else if (/\bqid\b|four times/.test(f)) code = "1-1-1-1";
  else if (/\b(tds|tid)\b|three times|thrice/.test(f)) code = "1-1-1";
  else if (/\b(bd|bid)\b|twice|two times/.test(f)) code = "1-0-1";
  else if (/\bhs\b|bedtime|at night|night/.test(f)) code = "0-0-1";
  else if (/\bod\b|once|daily|every morning|in the morning/.test(f)) code = "1-0-0";
  return { code, food };
}
