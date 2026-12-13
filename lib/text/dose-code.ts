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
  // Not every day (weekly, alternate days, monthly): no daily code, so no daily
  // reminders. The family sees the doctor's words instead.
  if (/week|alternate|every other day|\bmonth|\bstat\b|single dose|one dose|once only/.test(f)) return { code: null, food };
  if (/\b(sos|prn)\b|when needed|if needed|as needed/.test(f)) code = "SOS";
  else if (/every\s*(6|six)\s*(h|hr|hrs|hours?)\b|\bq6h\b/.test(f)) code = "1-1-1-1";
  else if (/every\s*(8|eight)\s*(h|hr|hrs|hours?)\b|\bq8h\b/.test(f)) code = "1-1-1";
  else if (/every\s*(12|twelve)\s*(h|hr|hrs|hours?)\b|\bq12h\b/.test(f)) code = "1-0-1";
  else if (/\bqid\b|four times/.test(f)) code = "1-1-1-1";
  else if (/\b(tds|tid)\b|three times|thrice/.test(f)) code = "1-1-1";
  else if (/\b(bd|bid)\b|twice|two times/.test(f)) code = "1-0-1";
  else if (/\bhs\b|bedtime|at night|night/.test(f)) code = "0-0-1";
  else if (/\bod\b|once|daily|every morning|in the morning/.test(f)) code = "1-0-0";
  // Only a meal named ("before breakfast", "after dinner"): that meal's time.
  else if (/breakfast|morning/.test(f)) code = "1-0-0";
  else if (/lunch|afternoon/.test(f)) code = "0-1-0";
  else if (/dinner|supper/.test(f)) code = "0-0-1";
  return { code, food };
}
