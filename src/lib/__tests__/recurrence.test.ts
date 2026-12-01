import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  firstIndexOnOrAfter,
  frequencyFromKey,
  monthlyEquivalent,
  occurrenceAt,
  previewOccurrences,
  projectOccurrences,
} from "../recurrence";

const monthly = frequencyFromKey("monthly")!;
const fortnightly = frequencyFromKey("fortnightly")!;
const quarterly = frequencyFromKey("quarterly")!;
const yearly = frequencyFromKey("yearly")!;
const weekly = frequencyFromKey("weekly")!;

describe("recurrence dates", () => {
  it("clamps month-end occurrences without drifting", () => {
    const rule = { startDate: "2026-01-31", frequency: monthly };

    assert.equal(occurrenceAt(rule, 0), "2026-01-31");
    assert.equal(occurrenceAt(rule, 1), "2026-02-28");
    assert.equal(occurrenceAt(rule, 2), "2026-03-31");
    assert.equal(occurrenceAt(rule, 3), "2026-04-30");
  });

  it("handles leap years and then returns to the 29th", () => {
    const rule = { startDate: "2024-01-31", frequency: monthly };
    assert.equal(occurrenceAt(rule, 1), "2024-02-29");
    assert.equal(occurrenceAt(rule, 2), "2024-03-31");

    const leapDay = { startDate: "2024-02-29", frequency: yearly };
    assert.equal(occurrenceAt(leapDay, 1), "2025-02-28");
    assert.equal(occurrenceAt(leapDay, 4), "2028-02-29");
  });

  it("steps weeks, fortnights, quarters, and years", () => {
    assert.equal(occurrenceAt({ startDate: "2026-01-05", frequency: weekly }, 3), "2026-01-26");
    assert.equal(occurrenceAt({ startDate: "2026-01-05", frequency: fortnightly }, 3), "2026-02-16");
    assert.equal(occurrenceAt({ startDate: "2026-01-15", frequency: quarterly }, 2), "2026-07-15");
    assert.equal(occurrenceAt({ startDate: "2026-01-15", frequency: yearly }, 1), "2027-01-15");
  });
});

describe("recurrence lookup", () => {
  it("finds the first occurrence on or after a date", () => {
    const rule = { startDate: "2026-01-31", frequency: monthly };
    assert.equal(firstIndexOnOrAfter(rule, "2026-02-27"), 1);
    assert.equal(firstIndexOnOrAfter(rule, "2026-02-28"), 1);
    assert.equal(firstIndexOnOrAfter(rule, "2026-03-01"), 2);
    assert.equal(firstIndexOnOrAfter(rule, "2026-01-01"), 0);
  });

  it("starts in the future without counting earlier occurrences", () => {
    const rule = { startDate: "2026-06-10", frequency: monthly };
    assert.equal(firstIndexOnOrAfter(rule, "2026-05-01"), 0);
    assert.deepEqual(previewOccurrences(rule, 2, "2026-05-01"), [
      { index: 0, date: "2026-06-10" },
      { index: 1, date: "2026-07-10" },
    ]);
  });

  it("stops projections at the end date", () => {
    const rule = {
      startDate: "2026-01-10",
      endDate: "2026-03-31",
      frequency: monthly,
    };
    const occurrences = projectOccurrences(rule, "2026-01-01", "2026-12-31", {
      startIndex: 0,
      limit: 12,
    });
    assert.deepEqual(
      occurrences.map((occurrence) => occurrence.date),
      ["2026-01-10", "2026-02-10", "2026-03-10"],
    );
  });

  it("includes overdue occurrences when projecting from a pointer", () => {
    const rule = { startDate: "2026-01-01", frequency: monthly, nextOccurrenceIndex: 2 };
    const occurrences = projectOccurrences(rule, "2026-05-01", "2026-05-31", {
      startIndex: rule.nextOccurrenceIndex,
      limit: 4,
    });
    assert.deepEqual(
      occurrences.map((occurrence) => occurrence.date),
      ["2026-03-01", "2026-04-01", "2026-05-01"],
    );
  });
});

describe("monthly commitment", () => {
  it("normalises each frequency to a monthly amount", () => {
    assert.equal(monthlyEquivalent(1200, monthly), 1200);
    assert.equal(monthlyEquivalent(1200, quarterly), 400);
    assert.equal(monthlyEquivalent(1200, yearly), 100);
    assert.equal(monthlyEquivalent(1200, weekly), (1200 * 52) / 12);
    assert.equal(monthlyEquivalent(1200, fortnightly), (1200 * 26) / 12);
  });
});
