import { describe, expect, it } from "vitest";
import type { StoreRow } from "@/core/domain/types";
import { firstDirection, sortStores } from "@/lib/storeTable";

const store = (over: Partial<StoreRow>): StoreRow => ({
  id: "x.com",
  name: "X",
  emails: 10,
  weeksSoFar: 49,
  weeksWithDeal: 10,
  typical: 30,
  bestFlat: 40,
  bestUpTo: null,
  lastDeal: "2026-12-01",
  ...over,
});

const rows = [
  store({ id: "a", name: "Alpha", emails: 5, typical: 40 }),
  store({ id: "b", name: "beta", emails: 50, typical: null }),
  store({ id: "c", name: "Gamma", emails: 20, typical: 60 }),
  store({ id: "d", name: "Delta", emails: 30, typical: 40 }),
];
const ids = (list: StoreRow[]) => list.map((r) => r.id);

describe("sortStores", () => {
  it("sorts numbers both ways, ties by most emails", () => {
    expect(ids(sortStores(rows, "typical", "descending"))).toEqual(["c", "d", "a", "b"]);
    expect(ids(sortStores(rows, "typical", "ascending"))).toEqual(["d", "a", "c", "b"]);
  });

  it("keeps missing values last in either direction", () => {
    expect(sortStores(rows, "typical", "ascending").at(-1)?.id).toBe("b");
    expect(sortStores(rows, "typical", "descending").at(-1)?.id).toBe("b");
  });

  it("sorts names alphabetically regardless of case, and dates as dates", () => {
    expect(ids(sortStores(rows, "name", "ascending"))).toEqual(["a", "b", "d", "c"]);
    const dated = [store({ id: "old", lastDeal: "2026-02-01" }), store({ id: "new", lastDeal: "2026-11-30" })];
    expect(ids(sortStores(dated, "lastDeal", "descending"))).toEqual(["new", "old"]);
  });

  it("doesn't change the list it was given", () => {
    sortStores(rows, "emails", "ascending");
    expect(ids(rows)).toEqual(["a", "b", "c", "d"]);
  });
});

describe("firstDirection", () => {
  it("starts names A to Z and numbers biggest first", () => {
    expect(firstDirection("name")).toBe("ascending");
    expect(firstDirection("typical")).toBe("descending");
  });
});
