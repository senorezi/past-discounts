import { describe, expect, it } from "vitest";
import type { StoreProfile } from "@/core/domain/types";
import { formatDayIn, formatDay, formatDollars, formatMonth, plural, storeHref } from "@/lib/format";
import { bestFigure, ladderRows, storeLine, weeksNote } from "@/lib/storeText";

// Brooks Brothers on 2026-12-05, from the public database (see the plan's Phase 1 results).
const brooks: StoreProfile = {
  id: "brooksbrothers.com",
  name: "Brooks Brothers",
  weeks: ["2026-11-23", "2026-11-30"],
  weeksSoFar: 49,
  weeksWithDeal: 48,
  lastDeal: "2026-12-04",
  longestGap: 1,
  bestFlat: { value: 40, weeks: 15, lastWeek: "2026-11-30" },
  bestUpTo: { value: 70, weeks: 3, lastWeek: "2026-02-09" },
  enough: true,
  typical: 40,
  quietest: { value: 20, upTo: false, week: "2026-05-11" },
  ladder: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((atLeast, i) => ({
    atLeast,
    weeks: [48, 48, 35, 32, 16, 11, 3, 0, 0][i],
  })),
  points: {},
  months: [],
  topEmails: [],
  dollarOff: { emails: 0, typical: null, top: [] },
  freeShippingEmails: 927,
  bogoEmails: 0,
};

describe("storeLine", () => {
  it("says what the page is based on, and nothing more for a busy store", () => {
    expect(storeLine(brooks)).toBe("Based on 49 weeks of emails since Jan 1.");
  });

  it("is candid when there are too few weeks, and when the store has gone quiet", () => {
    const thin = { ...brooks, weeksWithDeal: 2, enough: false, typical: null, lastDeal: "2026-09-25" };
    expect(storeLine(thin)).toBe(
      "Based on 49 weeks of emails since Jan 1. Only 2 weeks with a percentage discount, too few to say what’s typical.",
    );
    expect(storeLine({ ...brooks, lastDeal: "2026-09-25" })).toBe(
      "Based on 49 weeks of emails since Jan 1. None since Sep 25, 10 weeks ago.",
    );
  });

  it("says when there's been no percentage discount this year", () => {
    expect(storeLine({ ...brooks, weeksWithDeal: 0, bestFlat: null, bestUpTo: null })).toBe(
      "Based on 49 weeks of emails since Jan 1. No percentage discount this year.",
    );
  });
});

describe("bestFigure", () => {
  it("shows the best exact discount, with a higher 'up to' offer as its note", () => {
    expect(bestFigure(brooks)).toEqual({ value: "40%", note: "exact · up to 70%" });
    expect(bestFigure({ ...brooks, bestUpTo: { value: 30, weeks: 1, lastWeek: "2026-02-09" } })).toEqual({
      value: "40%",
      note: "exact",
    });
    expect(bestFigure({ ...brooks, bestFlat: null })).toEqual({ value: "70%", note: "only “up to” offers" });
    expect(bestFigure({ ...brooks, bestFlat: null, bestUpTo: null })).toEqual({ value: "—", note: "none this year" });
  });
});

describe("weeksNote", () => {
  it("says every week, or the longest gap and the latest", () => {
    expect(weeksNote({ ...brooks, weeksWithDeal: 49, longestGap: 0 })).toBe("every week");
    expect(weeksNote(brooks)).toBe("longest gap 1 week · latest Dec 4");
    expect(weeksNote({ ...brooks, longestGap: 0 })).toBe("latest Dec 4");
    expect(weeksNote({ ...brooks, weeksWithDeal: 0, lastDeal: null })).toBe("none this year");
  });
});

describe("ladderRows", () => {
  it("shows each run of equal counts once, at its highest level, and stops at the first level nobody reached", () => {
    // Brooks Brothers: 48, 48, 35, 32, 16, 11, 3, 0, 0
    expect(ladderRows(brooks).map((r) => [r.atLeast, r.weeks])).toEqual([
      [20, 48],
      [30, 35],
      [40, 32],
      [50, 16],
      [60, 11],
      [70, 3],
      [80, 0],
    ]);
  });

  it("collapses Macy's 10% to 50% into one row and tags the typical week's row", () => {
    const macys = {
      ...brooks,
      typical: 75,
      ladder: [10, 20, 30, 40, 50, 60, 70, 80, 90].map((atLeast, i) => ({
        atLeast,
        weeks: [49, 49, 49, 49, 49, 48, 47, 4, 0][i],
      })),
    };
    expect(ladderRows(macys).map((r) => [r.atLeast, r.weeks, r.typical])).toEqual([
      [50, 49, false],
      [60, 48, false],
      [70, 47, true],
      [80, 4, false],
      [90, 0, false],
    ]);
  });

  it("tags nothing without a typical week", () => {
    expect(ladderRows({ ...brooks, typical: null }).some((r) => r.typical)).toBe(false);
  });
});

describe("format", () => {
  it("writes dollars, months, plurals and store links", () => {
    expect(formatDollars(1250)).toBe("$1,250");
    expect(formatDollars(29.99)).toBe("$29.99");
    expect(formatDay("2026-11-30")).toBe("Mon, Nov 30");
    expect(formatMonth("2026-11")).toBe("Nov");
    expect(formatMonth("2026-11", true)).toBe("November");
    expect(plural(1, "week")).toBe("1 week");
    expect(plural(1927, "email")).toBe("1,927 emails");
    expect(storeHref("gap.com")).toBe("/stores/gap.com");
    expect(formatDayIn("2026-02-23", "2026")).toBe("Feb 23");
    expect(formatDayIn("2025-12-29", "2026")).toBe("Dec 29, 2025");
  });
});
