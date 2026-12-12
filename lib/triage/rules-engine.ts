import {
  RulebookSchema,
  type AnswerField,
  type CheckinAnswers,
  type Condition,
  type Level,
  type Rulebook,
  type TriageResult,
} from "./types";

// Pure, deterministic triage. The model never decides a level: it only fills
// CheckinAnswers. This file turns answers into red / amber / green.

const SEVERITY: Record<Level, number> = { green: 0, amber: 1, red: 2 };

export function parseRulebook(raw: unknown): Rulebook {
  const book = RulebookSchema.parse(raw);
  const ids = new Set<string>();
  for (const rule of book.rules) {
    if (ids.has(rule.id)) throw new Error(`Duplicate rule id ${rule.id}`);
    ids.add(rule.id);
  }
  return book;
}

/** What a rule can see besides today's answers. */
export type TriageContext = {
  emergency?: boolean;
  finalAttempt?: boolean;
  /** Days since discharge. Rules with minDay never fire when this is unknown. */
  day?: number;
  /** The last finished check-in's answers, for "two check-ins running" rules. */
  previous?: CheckinAnswers;
};

function holds(cond: Condition, answers: CheckinAnswers, previous: CheckinAnswers | undefined): boolean {
  const source = cond.prev ? previous : answers;
  if (!source) return false;
  const actual = source[cond.field];
  // Unanswered or unclear never satisfies a condition.
  if (actual === undefined || actual === null) return false;
  switch (cond.op) {
    case "eq":
      return actual === cond.value;
    case "gte":
      return typeof actual === "number" && typeof cond.value === "number" && actual >= cond.value;
    case "lte":
      return typeof actual === "number" && typeof cond.value === "number" && actual <= cond.value;
  }
}

/**
 * Evaluate one check-in.
 *
 * - Any red rule that fires is final, even if other answers are missing:
 *   we never wait for more questions when something is already dangerous.
 * - `emergency` (from emergency-word detection) is always red.
 * - Otherwise, if a required field is still unanswered, ask for it.
 * - `finalAttempt` = we already asked again; unanswered fields become amber.
 *   (A family that never replies never reaches triage: silence is handled by
 *   reminders, not flags. Research E2 found "no reply = amber" floods nurses.)
 */
export function triage(book: Rulebook, answers: CheckinAnswers, opts: TriageContext = {}): TriageResult {
  if (opts.emergency) {
    return { status: "complete", level: "red", firedRules: ["EMERGENCY"], reasons: ["Emergency words in the reply"] };
  }

  const fired = book.rules.filter(
    (rule) =>
      (rule.minDay === undefined || (opts.day !== undefined && opts.day >= rule.minDay)) &&
      rule.all.every((c) => holds(c, answers, opts.previous)),
  );
  const red = fired.filter((r) => r.level === "red");
  if (red.length > 0) {
    return {
      status: "complete",
      level: "red",
      firedRules: red.map((r) => r.id),
      reasons: red.map((r) => r.reason),
    };
  }

  const missing: AnswerField[] = book.required.filter(
    (field) => answers[field] === undefined || answers[field] === null,
  );

  if (missing.length > 0 && !opts.finalAttempt) {
    return { status: "needs_more", missing, firedRules: fired.map((r) => r.id) };
  }

  let level: Level = fired.reduce<Level>(
    (worst, r) => (SEVERITY[r.level] > SEVERITY[worst] ? r.level : worst),
    "green",
  );
  const reasons = fired.map((r) => r.reason);
  const firedRules = fired.map((r) => r.id);

  if (missing.length > 0) {
    // Replied, but skipped a question twice: a nurse should check.
    level = SEVERITY[level] < SEVERITY.amber ? "amber" : level;
    firedRules.push("UNANSWERED");
    reasons.push(`Not answered: ${missing.join(", ")}`);
  }

  return { status: "complete", level, firedRules, reasons };
}
