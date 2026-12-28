/** Grade maths kept in one place so student, teacher and admin views agree. */

export interface ScoredItem {
  score: number | null;
  maxScore: number;
  weight: number;
}

/**
 * Weighted percentage over *graded* items only, renormalised by the weight
 * actually covered. Ungraded work is excluded rather than counted as zero —
 * otherwise a student's average craters in week one and every dashboard lies.
 * Returns null when nothing has been graded yet.
 */
export function weightedAverage(items: ScoredItem[]): number | null {
  const graded = items.filter((i) => i.score !== null && i.maxScore > 0);
  if (graded.length === 0) return null;

  const coveredWeight = graded.reduce((sum, i) => sum + i.weight, 0);
  if (coveredWeight <= 0) {
    // No meaningful weights configured — fall back to a plain points average.
    const pts = graded.reduce((s, i) => s + (i.score as number), 0);
    const max = graded.reduce((s, i) => s + i.maxScore, 0);
    return max > 0 ? (pts / max) * 100 : null;
  }

  const earned = graded.reduce(
    (sum, i) => sum + ((i.score as number) / i.maxScore) * i.weight,
    0,
  );
  return (earned / coveredWeight) * 100;
}

export interface LetterGrade {
  letter: string;
  gpa: number;
  tone: "good" | "ok" | "warn" | "bad";
}

const SCALE: Array<{ min: number } & LetterGrade> = [
  { min: 93, letter: "A", gpa: 4.0, tone: "good" },
  { min: 90, letter: "A-", gpa: 3.7, tone: "good" },
  { min: 87, letter: "B+", gpa: 3.3, tone: "good" },
  { min: 83, letter: "B", gpa: 3.0, tone: "ok" },
  { min: 80, letter: "B-", gpa: 2.7, tone: "ok" },
  { min: 77, letter: "C+", gpa: 2.3, tone: "ok" },
  { min: 73, letter: "C", gpa: 2.0, tone: "warn" },
  { min: 70, letter: "C-", gpa: 1.7, tone: "warn" },
  { min: 60, letter: "D", gpa: 1.0, tone: "warn" },
  { min: 0, letter: "F", gpa: 0.0, tone: "bad" },
];

export function toLetter(pct: number | null): LetterGrade | null {
  if (pct === null || Number.isNaN(pct)) return null;
  return SCALE.find((s) => pct >= s.min) ?? SCALE[SCALE.length - 1];
}

export function formatPct(pct: number | null): string {
  return pct === null ? "—" : `${pct.toFixed(1)}%`;
}

/** Credit-weighted GPA across courses. */
export function cumulativeGpa(
  courses: Array<{ pct: number | null; credits: number }>,
): number | null {
  const scored = courses
    .map((c) => ({ g: toLetter(c.pct), credits: c.credits }))
    .filter((c): c is { g: LetterGrade; credits: number } => c.g !== null);
  if (scored.length === 0) return null;
  const credits = scored.reduce((s, c) => s + c.credits, 0);
  if (credits === 0) return null;
  return scored.reduce((s, c) => s + c.g.gpa * c.credits, 0) / credits;
}
