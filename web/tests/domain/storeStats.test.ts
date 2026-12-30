import { describe, expect, it } from "vitest";
import {
  ladder,
  longestGap,
  lowMedian,
  MIN_WEEKS_FOR_TYPICAL,
  monthlyBests,
  otherOffers,
  peak,
  storeStats,
  weeklyBests,
  type StoreDealRow,
} from "@/core/domain/storeStats";

const deal = (over: Partial<StoreDealRow>): StoreDealRow => ({
  companyId: "gap.com",
  emailId: 1,
  kind: "percent_off",
  week: "2026-01-05",
  localDate: "2026-01-06",
  value: 30,
  upTo: false,
  ...over,
});

/** Mondays from Jan 5, 2026: weeks(3) = ["2026-01-05", "2026-01-12", "2026-01-19"]. */
function weeks(n: number): string[] {
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 5 + 7 * i)).toISOString().slice(0, 10));
}

describe("lowMedian", () => {
  it("takes the middle value, and the lower middle on an even count", () => {
    expect(lowMedian([50, 10, 30])).toBe(30);
    expect(lowMedian([40, 10, 30, 20])).toBe(20);
    expect(lowMedian([])).toBeNull();
  });
});

describe("weeklyBests", () => {
  it("keeps the best per week, 'up to' offers included, an exact discount winning a tie", () => {
    const rows = [
      deal({ value: 50, upTo: true }),
      deal({ value: 50 }),
      deal({ value: 70, upTo: true, week: "2026-01-12" }),
      deal({ value: 20, week: "2026-01-12" }),
      deal({ kind: "amount_off", value: 99 }),
    ];
    expect(weeklyBests(rows)).toEqual({
      "2026-01-05": { value: 50, upTo: false },
      "2026-01-12": { value: 70, upTo: true },
    });
  });
});

describe("peak", () => {
  it("finds the highest exact and 'up to' values, the weeks that reached them, and the latest", () => {
    const rows = [
      deal({ value: 40, week: "2026-01-05" }),
      deal({ value: 40, week: "2026-01-05", emailId: 2 }),
      deal({ value: 40, week: "2026-02-02" }),
      deal({ value: 30, week: "2026-03-02" }),
      deal({ value: 70, upTo: true, week: "2026-01-12" }),
    ];
    expect(peak(rows, false)).toEqual({ value: 40, weeks: 2, lastWeek: "2026-02-02" });
    expect(peak(rows, true)).toEqual({ value: 70, weeks: 1, lastWeek: "2026-01-12" });
  });

  it("is null when the store has none of that kind", () => {
    expect(peak([deal({ upTo: true })], false)).toBeNull();
  });
});

describe("longestGap", () => {
  it("counts the empty weeks between two weeks with a deal", () => {
    expect(longestGap(["2026-01-05", "2026-01-12", "2026-02-09", "2026-02-16"])).toBe(3);
    expect(longestGap(["2026-01-12", "2026-01-05"])).toBe(0);
  });

  it("is null with fewer than two weeks", () => {
    expect(longestGap(["2026-01-05"])).toBeNull();
    expect(longestGap([])).toBeNull();
  });
});

describe("ladder", () => {
  it("counts the weeks whose best reached each level", () => {
    const steps = ladder([{ value: 30, upTo: false }, { value: 45, upTo: false }, { value: 10, upTo: true }]);
    expect(steps.slice(0, 5)).toEqual([
      { atLeast: 10, weeks: 3 },
      { atLeast: 20, weeks: 2 },
      { atLeast: 30, weeks: 2 },
      { atLeast: 40, weeks: 1 },
      { atLeast: 50, weeks: 0 },
    ]);
    expect(steps.at(-1)).toEqual({ atLeast: 90, weeks: 0 });
  });
});

describe("monthlyBests", () => {
  it("groups by the day the email arrived, not its week, and lists empty months", () => {
    const rows = [
      // The week of Dec 29 holds Jan 2: it counts for January.
      deal({ week: "2025-12-29", localDate: "2026-01-02", value: 50, emailId: 1 }),
      deal({ week: "2026-01-26", localDate: "2026-01-31", value: 20, emailId: 2 }),
      deal({ week: "2026-01-26", localDate: "2026-01-31", value: 25, emailId: 2 }),
      deal({ week: "2026-01-26", localDate: "2026-02-01", value: 40, emailId: 3 }),
    ];
    expect(monthlyBests(rows, ["2026-01", "2026-02", "2026-03"])).toEqual([
      { month: "2026-01", best: { value: 50, upTo: false }, emails: 2 },
      { month: "2026-02", best: { value: 40, upTo: false }, emails: 1 },
      { month: "2026-03", best: null, emails: 0 },
    ]);
  });
});

describe("storeStats", () => {
  it("sums up a store with enough weeks", () => {
    const values = [20, 50, 30, 20, 40];
    const rows = weeks(5).map((week, i) => deal({ week, localDate: week, value: values[i], emailId: i }));
    const stats = storeStats(rows, weeks(8));
    expect(stats).toMatchObject({
      weeksSoFar: 8,
      weeksWithDeal: 5,
      lastDeal: "2026-02-02",
      longestGap: 0,
      bestFlat: { value: 50, weeks: 1, lastWeek: "2026-01-12" },
      bestUpTo: null,
      enough: true,
      typical: 30,
      // The lowest weekly best; on a tie, the most recent week.
      quietest: { value: 20, upTo: false, week: "2026-01-26" },
    });
    expect(stats.ladder.find((s) => s.atLeast === 30)).toEqual({ atLeast: 30, weeks: 3 });
  });

  it("leaves out typical, quietest and the ladder under the minimum, but keeps the rest", () => {
    const rows = weeks(MIN_WEEKS_FOR_TYPICAL - 1).map((week) => deal({ week, localDate: week }));
    const stats = storeStats(rows, weeks(10));
    expect(stats).toMatchObject({ enough: false, typical: null, quietest: null, ladder: [] });
    expect(stats.weeksWithDeal).toBe(MIN_WEEKS_FOR_TYPICAL - 1);
    expect(stats.bestFlat?.value).toBe(30);
  });

  it("counts a store with only 'up to' offers", () => {
    const rows = [deal({ upTo: true, value: 60 })];
    expect(storeStats(rows, weeks(3))).toMatchObject({ weeksWithDeal: 1, bestFlat: null, bestUpTo: { value: 60 } });
  });

  it("is empty, not wrong, for a store with no percentage discount this year", () => {
    expect(storeStats([deal({ kind: "free_shipping", value: null })], weeks(3))).toMatchObject({
      weeksSoFar: 3,
      weeksWithDeal: 0,
      lastDeal: null,
      longestGap: null,
      bestFlat: null,
      bestUpTo: null,
      points: {},
    });
  });
});

describe("otherOffers", () => {
  it("counts emails per kind and takes the typical flat dollar amount from 5 or more", () => {
    const amounts = [10, 20, 30, 40, 1000].map((value, i) => deal({ kind: "amount_off", value, emailId: i }));
    const result = otherOffers([
      ...amounts,
      deal({ kind: "amount_off", value: 5000, upTo: true, emailId: 9 }),
      deal({ kind: "free_shipping", value: null, emailId: 1 }),
      deal({ kind: "free_shipping", value: null, emailId: 1 }),
      deal({ kind: "bogo", value: null, emailId: 2 }),
    ]);
    expect(result).toEqual({ dollarOffEmails: 6, typicalDollarOff: 30, freeShippingEmails: 1, bogoEmails: 1 });
  });

  it("has no typical amount under 5 flat dollar-off deals", () => {
    expect(otherOffers([deal({ kind: "amount_off", value: 25 })]).typicalDollarOff).toBeNull();
  });
});
