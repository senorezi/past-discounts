import { describe, expect, it } from "vitest";
import {
  latestMonth,
  openingMonth,
  openingWeek,
  parseHistoryView,
  shortView,
  shownMonth,
  withHistoryView,
} from "@/lib/historyView";

const store = (...weeks: string[]) => ({
  weeks: { "2026-12-28": null, ...Object.fromEntries(weeks.map((w) => [w, { value: 30, upTo: false }])) },
});

const parse = (qs: string) => parseHistoryView(new URLSearchParams(qs));

describe("parseHistoryView", () => {
  it("reads a year, a month with its year, and a week in its month", () => {
    expect(parse("")).toEqual({});
    expect(parse("year=2025")).toEqual({ year: "2025" });
    expect(parse("month=2026-03")).toEqual({ year: "2026", month: "2026-03" });
    expect(parse("month=2026-03&week=2026-03-09")).toEqual({ year: "2026", month: "2026-03", week: "2026-03-09" });
    expect(parse("month=2026-04&week=2026-04-01").week).toBe("2026-04-01"); // the month's first, cut week
  });

  it.each(["year=26", "month=2026-13", "week=2026-03-09", "month=March"])("drops %s", (qs) => expect(parse(qs)).toEqual({}));

  it("drops a week that isn't one of the month's", () => {
    for (const week of ["2026-04-06", "2026-03-10", "2026-02-30"]) {
      expect(parse(`month=2026-03&week=${week}`)).toEqual({ year: "2026", month: "2026-03" });
    }
  });
});

describe("the month shown", () => {
  const today = "2026-12-27";

  it("can be up to the current month, or December of a past year", () => {
    expect(latestMonth("2026", "2026-03-02")).toBe("2026-03");
    expect(latestMonth("2025", "2026-03-02")).toBe("2025-12");
  });

  it("opens on the newest month with a discount from any of the stores", () => {
    expect(openingMonth([store("2026-11-30", "2026-12-01"), store("2026-08-03")], "2026", today)).toBe("2026-12");
    expect(openingMonth([store("2026-08-03")], "2026", today)).toBe("2026-08");
    expect(openingMonth([store()], "2026", today)).toBe("2026-12");
  });

  it("opens on the month of the offer a store was picked for", () => {
    const stores = [store("2026-12-01"), store("2026-11-30")];
    expect(openingMonth(stores, "2026", today, "2026-11-30")).toBe("2026-11");
    expect(openingMonth(stores, "2026", today, "2026-10-05")).toBe("2026-12"); // no such offer
    expect(openingMonth(stores, "2025", today, "2026-11-30")).toBe("2026-12"); // another year
  });

  it("is the address's when it's in the year shown and has started", () => {
    expect(shownMonth({ year: "2026", month: "2026-03" }, "2026", today, "2026-11")).toBe("2026-03");
    expect(shownMonth({ year: "2026", month: "2026-12" }, "2026", today, "2026-11")).toBe("2026-12");
    expect(shownMonth({ year: "2026", month: "2026-05" }, "2026", "2026-04-30", "2026-04")).toBe("2026-04");
    expect(shownMonth({ year: "2026", month: "2026-03" }, "2025", today, "2025-12")).toBe("2025-12");
    expect(shownMonth({}, "2026", today, "2026-11")).toBe("2026-11");
  });
});

describe("the week whose emails open by themselves", () => {
  it("is the month's newest with a discount", () => {
    expect(openingWeek([store("2026-12-07", "2026-12-21", "2026-11-23")], "2026-12", "newest")).toBe("2026-12-21");
  });

  it("is none in a month without a percentage discount", () => {
    expect(openingWeek([store("2026-12-07")], "2026-03", "newest")).toBeUndefined();
    expect(openingWeek([store()], "2026-12", "newest")).toBeUndefined(); // offers, but no percentage
  });

  it("is from the store added last, unless it has none that month", () => {
    const first = store("2026-12-21");
    expect(openingWeek([first, store("2026-12-07")], "2026-12", "newest")).toBe("2026-12-07");
    expect(openingWeek([first, store("2026-08-03")], "2026-12", "newest")).toBe("2026-12-21");
  });

  it("is the one with the offer a store was picked for", () => {
    const stores = [store("2026-12-14", "2026-12-21")];
    expect(openingWeek(stores, "2026-12", "offer", "2026-12-19")).toBe("2026-12-14");
    expect(openingWeek(stores, "2026-12", "offer", "2026-12-08")).toBe("2026-12-21"); // no such offer
    expect(openingWeek(stores, "2026-12", "offer")).toBe("2026-12-21"); // picked by name
  });

  it("is the newest once a month is chosen, even the picked offer's own month", () => {
    const stores = [store("2026-12-14", "2026-12-21")];
    expect(openingWeek(stores, "2026-12", "newest", "2026-12-19")).toBe("2026-12-21");
  });

  it("is none after a week was closed", () => {
    expect(openingWeek([store("2026-12-14")], "2026-12", "closed", "2026-12-14")).toBeUndefined();
  });
});

describe("shortView", () => {
  const short = (view: Parameters<typeof shortView>[0], opening = "2026-12") => shortView(view, "2026", opening);

  it("leaves out the newest year and the month it opens on", () => {
    expect(short({ year: "2026" })).toEqual({});
    expect(short({ month: "2026-12" })).toEqual({});
    expect(short({ month: "2025-12" }, "2025-12")).toEqual({ year: "2025" });
    expect(short({ month: "2026-12" }, "2026-11")).toEqual({ month: "2026-12" });
  });

  it("keeps everything else", () => {
    for (const view of [{}, { year: "2025" }, { month: "2026-03" }, { month: "2026-12", week: "2026-12-07" }]) {
      expect(short(view)).toEqual(view);
    }
  });
});

describe("withHistoryView", () => {
  it("adds the view after the address's own parameters, replacing an earlier one", () => {
    expect(withHistoryView("/stores/gap.com", {})).toBe("/stores/gap.com");
    expect(withHistoryView("/stores/gap.com", { year: "2025" })).toBe("/stores/gap.com?year=2025");
    expect(withHistoryView("/?stores=gap.com,jcrew.com&upTo=0", { month: "2026-03" })).toBe(
      "/?stores=gap.com,jcrew.com&upTo=0&month=2026-03",
    );
    expect(withHistoryView("/x?month=2026-03&week=2026-03-09&upTo=0", { year: "2026" })).toBe("/x?upTo=0&year=2026");
    expect(withHistoryView("/x?month=2026-03", {})).toBe("/x");
  });

  it("round-trips", () => {
    const view = { year: "2026", month: "2026-03", week: "2026-03-30" };
    expect(parse(withHistoryView("/x?upTo=0", view).split("?")[1])).toEqual(view);
  });
});
