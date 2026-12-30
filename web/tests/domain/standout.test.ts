import { describe, expect, it } from "vitest";
import { standouts, type RecentDealRow, type StandoutStore } from "@/core/domain/standout";
import { storeStats, type StoreDealRow } from "@/core/domain/storeStats";

const WEEKS = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02", "2026-02-09"];

/** A store whose weekly bests are the given values, one per week from Jan 5. */
function store(id: string, bests: number[]): StandoutStore {
  const rows: StoreDealRow[] = bests.map((value, i) => ({
    companyId: id,
    emailId: i,
    kind: "percent_off",
    week: WEEKS[i],
    localDate: WEEKS[i],
    value,
    upTo: false,
  }));
  return { id, name: id.toUpperCase(), stats: storeStats(rows, WEEKS) };
}

const recent = (companyId: string, value: number, over: Partial<RecentDealRow> = {}): RecentDealRow => ({
  companyId,
  emailId: value,
  receivedAt: "2026-02-10T15:00:00Z",
  day: "2026-02-10",
  subject: `${value}% off`,
  week: "2026-02-09",
  value,
  upTo: false,
  rawText: `${value}% off`,
  context: null,
  inSubject: true,
  scope: null,
  items: null,
  categories: [],
  conditions: [],
  ...over,
});

describe("standouts", () => {
  it("lists each store's best recent offer, biggest first, next to its typical week", () => {
    const stores = [store("a.com", [20, 20, 30, 20, 20, 60]), store("b.com", [70, 70, 70, 70, 70, 80])];
    const result = standouts(stores, [recent("a.com", 40), recent("a.com", 60), recent("b.com", 80)]);
    expect(result.map((s) => [s.id, s.value, s.typical, s.weeksAtLeast, s.weeksSoFar])).toEqual([
      ["b.com", 80, 70, 1, 6],
      ["a.com", 60, 20, 1, 6],
    ]);
    expect(result[1].email).toMatchObject({ id: 60, week: "2026-02-09", subject: "60% off" });
    expect(result[1].name).toBe("A.COM");
  });

  it("leaves out stores with too few weeks to say what's usual, and stores with nothing recent", () => {
    const stores = [store("thin.com", [90, 90]), store("quiet.com", [30, 30, 30, 30, 30])];
    expect(standouts(stores, [recent("thin.com", 90)])).toEqual([]);
  });

  it("on equal values puts an exact discount first, then the rarer one for its store, then the newer email", () => {
    const stores = [
      store("upto.com", [10, 10, 10, 10, 10, 50]),
      store("often.com", [50, 50, 50, 50, 50, 50]),
      store("rare.com", [10, 10, 10, 10, 10, 50]),
      store("newer.com", [10, 10, 10, 10, 10, 50]),
    ];
    const result = standouts(stores, [
      recent("upto.com", 50, { upTo: true }),
      recent("often.com", 50),
      recent("rare.com", 50, { receivedAt: "2026-02-10T10:00:00Z" }),
      recent("newer.com", 50, { receivedAt: "2026-02-11T10:00:00Z" }),
    ]);
    expect(result.map((s) => s.id)).toEqual(["newer.com", "rare.com", "often.com", "upto.com"]);
  });

  it("picks a store's newest email when its best offer repeats, and an exact one over an equal up to", () => {
    const stores = [store("a.com", [40, 40, 40, 40, 40, 40])];
    const rows = [
      recent("a.com", 40, { emailId: 1, receivedAt: "2026-02-09T10:00:00Z" }),
      recent("a.com", 40, { emailId: 2, receivedAt: "2026-02-11T10:00:00Z" }),
      recent("a.com", 40, { emailId: 3, receivedAt: "2026-02-12T10:00:00Z", upTo: true }),
    ];
    expect(standouts(stores, rows)[0].email.id).toBe(2);
  });

  it("shows at most the limit", () => {
    const stores = ["a", "b", "c"].map((s) => store(`${s}.com`, [10, 10, 10, 10, 10]));
    expect(standouts(stores, stores.map((s) => recent(s.id, 20)), 2)).toHaveLength(2);
  });
});
