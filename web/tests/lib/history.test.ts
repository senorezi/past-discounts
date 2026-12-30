import { describe, expect, it } from "vitest";
import {
  bestOf,
  cellState,
  cellText,
  hasDiscount,
  headline,
  monthColumns,
  weekColumns,
  weeksHint,
  type Points,
} from "@/lib/history";

const months = monthColumns("2026", "2026-11-04");
const exact = (value: number) => ({ value, upTo: false });
const upTo = (value: number) => ({ value, upTo: true });
const key = (m: number) => `2026-${String(m).padStart(2, "0")}`;
const year = (values: Record<number, Points[string]>): Points =>
  Object.fromEntries(Object.entries(values).map(([m, p]) => [key(Number(m)), p]));

describe("columns", () => {
  it("always has 12 months, the ones not started marked", () => {
    expect(months).toHaveLength(12);
    expect(months[1]).toEqual({
      key: "2026-02", from: "2026-02-01", to: "2026-02-28", label: "Feb", name: "February", future: false,
    });
    expect(months.filter((c) => c.future).map((c) => c.label)).toEqual(["Dec"]);
    expect(monthColumns("2025", "2026-11-04").some((c) => c.future)).toBe(false);
  });

  it("has a month's weeks with readable ranges", () => {
    const weeks = weekColumns("2026-03", "2026-03-20");
    expect(weeks.map((c) => c.label)).toEqual(["Mar 1", "Mar 2–8", "Mar 9–15", "Mar 16–22", "Mar 23–29", "Mar 30–31"]);
    expect(weeks[1].name).toBe("March 2–8");
    expect(weeks.map((c) => c.future)).toEqual([false, false, false, false, true, true]);
  });
});

describe("cellState and cellText", () => {
  it("keeps a real 0%, no percentage, no record and the future apart", () => {
    const points = year({ 1: exact(0), 2: null, 4: upTo(60), 5: exact(40) });
    const at = (m: number) => [cellState(months[m - 1], points), cellText(months[m - 1], points)];
    expect(at(1)).toEqual(["discount", "0% off"]);
    expect(at(2)).toEqual(["no-percentage", "no percentage discount"]);
    expect(at(3)).toEqual(["no-record", "no offers on record"]);
    expect(at(4)).toEqual(["discount", "up to 60% off"]);
    expect(at(5)).toEqual(["discount", "40% off"]);
    expect(at(12)).toEqual(["future", "not yet"]);
  });
});

describe("bestOf and headline", () => {
  const say = (points: Points) => headline(bestOf(months, points), "2026");

  it("names one best month", () => {
    expect(say(year({ 1: exact(70), 7: upTo(85), 8: null }))).toBe("July had the biggest discount, up to 85% off");
  });

  it("puts an exact discount above an equal 'up to' one", () => {
    expect(bestOf(months, year({ 1: upTo(70), 2: exact(70), 3: upTo(70) }))?.columns.map((c) => c.label)).toEqual(["Feb"]);
  });

  it("names up to three tied months, then counts them", () => {
    expect(say(year({ 1: exact(50), 2: exact(50), 11: exact(50) }))).toBe(
      "January, February and November had the biggest discount, 50% off",
    );
    expect(say(year({ 1: exact(50), 2: exact(50), 3: exact(50), 11: exact(50) }))).toBe(
      "4 months reached the biggest discount, 50% off",
    );
  });

  it("says so when there are none", () => {
    expect(say(year({ 1: null }))).toBe("No percentage discounts in 2026");
  });

  it("finds a month's best weeks the same way", () => {
    const weeks = weekColumns("2026-03", "2026-12-01");
    const best = bestOf(weeks, { "2026-03-02": exact(60), "2026-03-09": exact(60), "2026-03-16": exact(40) });
    expect(best?.columns.map((c) => c.name)).toEqual(["March 2–8", "March 9–15"]);
  });
});

describe("the line about a month's weeks", () => {
  const weeks = weekColumns("2026-03", "2026-03-20");

  it("knows a month with a percentage discount, even 0%, from one without", () => {
    expect(hasDiscount(weeks, [{ "2026-03-02": exact(0) }])).toBe(true);
    expect(hasDiscount(weeks, [{}, { "2026-03-09": upTo(40) }])).toBe(true);
    expect(hasDiscount(weeks, [{ "2026-03-02": null }])).toBe(false); // offers, but no percentage
    expect(hasDiscount(weeks, [{ "2026-04-01": exact(30) }])).toBe(false); // another month's
    expect(hasDiscount(weeks, [])).toBe(false);
  });

  it("points to the weeks only when one of them has emails", () => {
    expect(weeksHint(true, "March 2026")).toBe("Select a week to see its emails");
    expect(weeksHint(false, "March 2026")).toBe("No percentage discounts in March 2026");
  });
});
