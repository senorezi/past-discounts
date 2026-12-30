// "Biggest offers this week": the highest percentage discounts of the last few
// days, each next to what that store usually offers.

import { isBetter, toStoreEmail, type WeekDealRow } from "./rules";
import type { Standout, StoreStats } from "./types";

/** How many offers the strip shows. */
export const STANDOUT_LIMIT = 6;

/** The days the strip looks back over, today included. */
export const STANDOUT_DAYS = 7;

export type StandoutStore = { id: string; name: string; stats: StoreStats };

/** One recent percentage discount with its email. */
export type RecentDealRow = WeekDealRow & { week: string };

/**
 * Each store's best recent offer (the newest email on a tie), biggest first. Only
 * stores with enough weeks for a typical week, so every offer can be set next to
 * its store's usual. On equal values an exact discount beats an "up to", then the
 * offer that's rarer for its store, then the newer email.
 */
export function standouts(stores: StandoutStore[], recent: RecentDealRow[], limit = STANDOUT_LIMIT): Standout[] {
  const best = new Map<string, RecentDealRow>();
  for (const row of recent) {
    const current = best.get(row.companyId);
    const tie = current && row.value === current.value && row.upTo === current.upTo;
    if (!current || isBetter(row, current) || (tie && row.receivedAt > current.receivedAt)) {
      best.set(row.companyId, row);
    }
  }

  const offers: Standout[] = [];
  for (const store of stores) {
    const row = best.get(store.id);
    const { stats } = store;
    if (!row || !stats.enough || stats.typical === null) continue;
    offers.push({
      id: store.id,
      name: store.name,
      value: row.value,
      upTo: row.upTo,
      typical: stats.typical,
      weeksAtLeast: Object.values(stats.points).filter((p) => p.value >= row.value).length,
      weeksSoFar: stats.weeksSoFar,
      email: toStoreEmail(row),
    });
  }

  return offers
    .sort(
      (a, b) =>
        b.value - a.value ||
        Number(a.upTo) - Number(b.upTo) ||
        a.weeksAtLeast - b.weeksAtLeast ||
        b.email.receivedAt.localeCompare(a.email.receivedAt),
    )
    .slice(0, limit);
}
