// Sorting the all-stores table.

import type { StoreRow } from "@/core/domain/types";

export type StoreSortKey = "name" | "emails" | "weeksWithDeal" | "typical" | "bestFlat" | "bestUpTo" | "lastDeal";
export type SortDirection = "ascending" | "descending";

/** Which way a column sorts first: names A to Z, everything else biggest or latest first. */
export function firstDirection(key: StoreSortKey): SortDirection {
  return key === "name" ? "ascending" : "descending";
}

/**
 * Sorts rows by a column. Missing values (no exact discount, too few weeks for
 * typical) always go last, whichever the direction; ties fall back to most emails.
 */
export function sortStores(rows: StoreRow[], key: StoreSortKey, direction: SortDirection): StoreRow[] {
  const sign = direction === "ascending" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x === null || y === null) {
      if (x !== y) return x === null ? 1 : -1;
    } else if (x !== y) {
      return sign * (typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number));
    }
    return b.emails - a.emails || a.name.localeCompare(b.name);
  });
}
