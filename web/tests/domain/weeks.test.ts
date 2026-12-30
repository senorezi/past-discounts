import { describe, expect, it } from "vitest";
import {
  isIsoDate,
  isIsoMonth,
  lastYearStart,
  localDate,
  monthOf,
  monthRange,
  monthsOfYear,
  weekOf,
  weeksOfMonth,
  weekStartInMonth,
  weeksBetween,
  weeksOfYear,
  yearStart,
} from "@/core/domain/weeks";

describe("localDate", () => {
  it("uses the site's time zone, not UTC", () => {
    // 03:30 UTC on Jan 1 is still Dec 31 in New York.
    expect(localDate(new Date("2026-01-01T03:30:00Z"), "America/New_York")).toBe("2025-12-31");
    expect(localDate(new Date("2026-01-01T05:30:00Z"), "America/New_York")).toBe("2026-01-01");
  });
});

describe("weekOf", () => {
  it("returns the Monday on or before the date", () => {
    expect(weekOf("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekOf("2026-12-13")).toBe("2026-12-07"); // Sunday
    expect(weekOf("2026-01-01")).toBe("2025-12-29"); // Thursday, week starts last year
  });
});

describe("weeksOfYear", () => {
  it("runs from the week containing Jan 1 through this week", () => {
    expect(yearStart("2026-01-20")).toBe("2026-01-01");
    expect(weeksOfYear("2026-01-20")).toEqual(["2025-12-29", "2026-01-05", "2026-01-12", "2026-01-19"]);
  });

  it("includes the current week on its Monday", () => {
    expect(weeksOfYear("2026-01-05")).toEqual(["2025-12-29", "2026-01-05"]);
  });
});

describe("lastYearStart", () => {
  it("is Jan 1 of the year before, on the first and last day of a year", () => {
    expect(lastYearStart("2027-01-01")).toBe("2026-01-01");
    expect(lastYearStart("2026-12-31")).toBe("2025-01-01");
  });
});

describe("isIsoDate", () => {
  it.each(["2026-12-07", "2024-02-29"])("accepts %s", (value) => expect(isIsoDate(value)).toBe(true));
  it.each(["2026-02-30", "2025-02-29", "2026-1-5", "2026-12-07T00:00", "", "monday"])("rejects %j", (value) =>
    expect(isIsoDate(value)).toBe(false),
  );
});

describe("weeksBetween", () => {
  it("counts whole weeks between two Mondays, across a year", () => {
    expect(weeksBetween("2026-01-05", "2026-01-05")).toBe(0);
    expect(weeksBetween("2025-12-29", "2026-01-12")).toBe(2);
    // Across the switch to daylight saving time (Mar 8, 2026) the count stays whole.
    expect(weeksBetween("2026-03-02", "2026-03-16")).toBe(2);
  });
});

describe("monthOf and monthsOfYear", () => {
  it("lists January through the current month", () => {
    expect(monthOf("2026-03-31")).toBe("2026-03");
    expect(monthsOfYear("2026-03-04")).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(monthsOfYear("2026-01-01")).toEqual(["2026-01"]);
    expect(monthsOfYear("2026-12-31")).toHaveLength(12);
  });
});

describe("monthRange and isIsoMonth", () => {
  it("gives a month's days as a half-open range, across a year end", () => {
    expect(monthRange("2026-11")).toEqual({ from: "2026-11-01", to: "2026-12-01" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2027-01-01" });
  });

  it("accepts only YYYY-MM with a real month", () => {
    expect(isIsoMonth("2026-01")).toBe(true);
    expect(["2026-00", "2026-13", "2026-1", "2026-01-01", "Nov"].some(isIsoMonth)).toBe(false);
  });
});

describe("weeksOfMonth and weekStartInMonth", () => {
  it("cuts Monday weeks at the month's edges", () => {
    expect(weeksOfMonth("2026-03")).toEqual([
      { from: "2026-03-01", to: "2026-03-01" }, // Sunday
      { from: "2026-03-02", to: "2026-03-08" },
      { from: "2026-03-09", to: "2026-03-15" },
      { from: "2026-03-16", to: "2026-03-22" },
      { from: "2026-03-23", to: "2026-03-29" },
      { from: "2026-03-30", to: "2026-03-31" },
    ]);
    // February 2027 starts on a Monday and has exactly 4 weeks.
    expect(weeksOfMonth("2027-02").map((w) => w.from)).toEqual(["2027-02-01", "2027-02-08", "2027-02-15", "2027-02-22"]);
  });

  it("finds every day's week among its month's weeks", () => {
    expect(weekStartInMonth("2026-04-02")).toBe("2026-04-01"); // its Monday is Mar 30
    expect(weekStartInMonth("2026-03-31")).toBe("2026-03-30");
    for (const day of ["2026-01-01", "2026-03-01", "2026-12-31", "2028-02-29"]) {
      const week = weeksOfMonth(day.slice(0, 7)).find((w) => w.from <= day && day <= w.to);
      expect(weekStartInMonth(day)).toBe(week?.from);
    }
  });
});
