// One store's year, summed up: its best discounts, a typical week, its quietest
// week, how often it sends a deal, and where a given percentage falls.

import { isBetter } from "./rules";
import type { LadderStep, MonthBest, Peak, StoreStats, WeekPoint } from "./types";
import { monthOf, weeksBetween } from "./weeks";

/** Fewer weeks with a deal than this, and "typical" would mislead; the page says so instead. */
export const MIN_WEEKS_FOR_TYPICAL = 5;

/** Fewer flat dollar-off deals than this, and there's no typical amount. */
export const MIN_DEALS_FOR_TYPICAL_AMOUNT = 5;

/** The levels of the "Is X% good here?" ladder. */
export const LADDER_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90] as const;

export type DealKind = "percent_off" | "amount_off" | "free_shipping" | "bogo";

/** One published deal of any kind, with just what the statistics need. */
export type StoreDealRow = {
  companyId: string;
  emailId: number;
  kind: string;
  week: string;
  localDate: string;
  value: number | null;
  upTo: boolean;
};

type PercentRow = StoreDealRow & { value: number };

function percentDeals(rows: StoreDealRow[]): PercentRow[] {
  return rows.filter((r): r is PercentRow => r.kind === "percent_off" && r.value !== null);
}

/** The median, taking the lower middle value on an even count, so the result is a value that occurred. */
export function lowMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** The best percentage discount in each week. */
export function weeklyBests(rows: StoreDealRow[]): Record<string, WeekPoint> {
  const points: Record<string, WeekPoint> = {};
  for (const row of percentDeals(rows)) {
    const point = { value: row.value, upTo: row.upTo };
    if (isBetter(point, points[row.week])) points[row.week] = point;
  }
  return points;
}

/** The highest exact (or "up to") percentage: its value, how many weeks reached it, and the latest. */
export function peak(rows: StoreDealRow[], upTo: boolean): Peak | null {
  const deals = percentDeals(rows).filter((r) => r.upTo === upTo);
  if (deals.length === 0) return null;
  const value = Math.max(...deals.map((r) => r.value));
  const weeks = [...new Set(deals.filter((r) => r.value === value).map((r) => r.week))].sort();
  return { value, weeks: weeks.length, lastWeek: weeks[weeks.length - 1] };
}

/** Most weeks in a row with no deal, between two weeks that had one. Null with fewer than two such weeks. */
export function longestGap(dealWeeks: string[]): number | null {
  const weeks = [...new Set(dealWeeks)].sort();
  if (weeks.length < 2) return null;
  let longest = 0;
  for (let i = 1; i < weeks.length; i++) longest = Math.max(longest, weeksBetween(weeks[i - 1], weeks[i]) - 1);
  return longest;
}

/** How many weeks' best reached each level. Weeks without a deal reach none. */
export function ladder(bests: WeekPoint[]): LadderStep[] {
  return LADDER_STEPS.map((atLeast) => ({ atLeast, weeks: bests.filter((b) => b.value >= atLeast).length }));
}

/** The best percentage discount per month, by the day each email arrived, and how many emails had one. */
export function monthlyBests(rows: StoreDealRow[], months: string[]): MonthBest[] {
  const byMonth = new Map<string, { best: WeekPoint | null; emails: Set<number> }>(
    months.map((m) => [m, { best: null, emails: new Set() }]),
  );
  for (const row of percentDeals(rows)) {
    const month = byMonth.get(monthOf(row.localDate));
    if (!month) continue;
    const point = { value: row.value, upTo: row.upTo };
    if (isBetter(point, month.best ?? undefined)) month.best = point;
    month.emails.add(row.emailId);
  }
  return months.map((m) => ({ month: m, best: byMonth.get(m)!.best, emails: byMonth.get(m)!.emails.size }));
}

/** A store's percentage discounts over `weeks` (every week so far this year), summed up. */
export function storeStats(rows: StoreDealRow[], weeks: string[]): StoreStats {
  const deals = percentDeals(rows);
  const points = weeklyBests(rows);
  const dealWeeks = Object.keys(points).sort();
  const bests = dealWeeks.map((w) => points[w]);
  const enough = dealWeeks.length >= MIN_WEEKS_FOR_TYPICAL;

  let quietest: StoreStats["quietest"] = null;
  if (enough) {
    // The lowest weekly best; on a tie, the most recent week.
    for (const week of dealWeeks) {
      const p = points[week];
      if (!quietest || p.value <= quietest.value) quietest = { ...p, week };
    }
  }

  return {
    weeksSoFar: weeks.length,
    weeksWithDeal: dealWeeks.length,
    lastDeal: deals.length ? deals.reduce((a, r) => (r.localDate > a ? r.localDate : a), "") : null,
    longestGap: longestGap(dealWeeks),
    bestFlat: peak(rows, false),
    bestUpTo: peak(rows, true),
    enough,
    typical: enough ? lowMedian(bests.map((b) => b.value)) : null,
    quietest,
    ladder: enough ? ladder(bests) : [],
    points,
  };
}

/** Counts of a store's other offers, by email, and its typical flat dollar amount. */
export function otherOffers(rows: StoreDealRow[]): {
  dollarOffEmails: number;
  typicalDollarOff: number | null;
  freeShippingEmails: number;
  bogoEmails: number;
} {
  const emailsOf = (kind: DealKind) => new Set(rows.filter((r) => r.kind === kind).map((r) => r.emailId)).size;
  const flatAmounts = rows
    .filter((r) => r.kind === "amount_off" && r.value !== null && !r.upTo)
    .map((r) => r.value as number);
  return {
    dollarOffEmails: emailsOf("amount_off"),
    typicalDollarOff: flatAmounts.length >= MIN_DEALS_FOR_TYPICAL_AMOUNT ? lowMedian(flatAmounts) : null,
    freeShippingEmails: emailsOf("free_shipping"),
    bogoEmails: emailsOf("bogo"),
  };
}
