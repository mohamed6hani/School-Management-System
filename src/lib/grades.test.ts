import test from "node:test";
import assert from "node:assert/strict";
import { cumulativeGpa, formatPct, toLetter, weightedAverage } from "./grades";

test("weightedAverage is null until something is graded", () => {
  assert.equal(weightedAverage([]), null);
  assert.equal(
    weightedAverage([
      { score: null, maxScore: 100, weight: 50 },
      { score: null, maxScore: 100, weight: 50 },
    ]),
    null,
  );
});

test("ungraded work is renormalised out, not counted as zero", () => {
  // 90/100 at weight 40 and 30/100 at weight 20, with weight 40 still
  // ungraded: covered weight is 60, earned is 42 → 70%. A zero-filling
  // implementation would report 42% and crater every week-one dashboard.
  const pct = weightedAverage([
    { score: 90, maxScore: 100, weight: 40 },
    { score: 30, maxScore: 100, weight: 20 },
    { score: null, maxScore: 100, weight: 40 },
  ]);
  assert.ok(pct !== null);
  assert.ok(Math.abs(pct - 70) < 1e-9, `expected 70, got ${pct}`);
});

test("zero configured weight falls back to a plain points average", () => {
  const pct = weightedAverage([
    { score: 40, maxScore: 50, weight: 0 },
    { score: 10, maxScore: 50, weight: 0 },
  ]);
  assert.ok(pct !== null);
  assert.ok(Math.abs(pct - 50) < 1e-9, `expected 50, got ${pct}`);
});

test("items with maxScore 0 are excluded instead of dividing by zero", () => {
  const pct = weightedAverage([
    { score: 5, maxScore: 0, weight: 50 },
    { score: 80, maxScore: 100, weight: 50 },
  ]);
  assert.ok(pct !== null);
  assert.ok(Math.abs(pct - 80) < 1e-9, `expected 80, got ${pct}`);
});

test("letter boundaries land exactly on the scale", () => {
  assert.equal(toLetter(100)?.letter, "A");
  assert.equal(toLetter(93)?.letter, "A");
  assert.equal(toLetter(92.999)?.letter, "A-");
  assert.equal(toLetter(90)?.letter, "A-");
  assert.equal(toLetter(60)?.letter, "D");
  assert.equal(toLetter(59.999)?.letter, "F");
  assert.equal(toLetter(0)?.letter, "F");
  assert.equal(toLetter(null), null);
  assert.equal(toLetter(Number.NaN), null);
});

test("cumulativeGpa weights by credits and skips ungraded courses", () => {
  // A (4.0) × 3 credits + C (2.0) × 1 credit = 14 quality points / 4 credits.
  const gpa = cumulativeGpa([
    { pct: 95, credits: 3 },
    { pct: 74, credits: 1 },
    { pct: null, credits: 10 },
  ]);
  assert.ok(gpa !== null);
  assert.ok(Math.abs(gpa - 3.5) < 1e-9, `expected 3.5, got ${gpa}`);

  assert.equal(cumulativeGpa([]), null);
  assert.equal(cumulativeGpa([{ pct: null, credits: 3 }]), null);
  assert.equal(cumulativeGpa([{ pct: 90, credits: 0 }]), null);
});

test("formatPct renders the empty state as an em dash", () => {
  assert.equal(formatPct(null), "—");
  assert.equal(formatPct(58.94), "58.9%");
});
