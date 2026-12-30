// The site's questions, answered from the public database.
// Each use case receives its dependencies; composition.ts supplies the real ones.

import { storeHistory } from "../domain/history";
import { groupWeek, toStoreEmail } from "../domain/rules";
import { STANDOUT_DAYS, standouts } from "../domain/standout";
import { monthlyBests, otherOffers, storeStats, type StoreDealRow } from "../domain/storeStats";
import type {
  Company,
  CompanyWeek,
  Period,
  Standout,
  StoreHistory,
  StoreProfile,
  StoreRow,
  StoreStats,
} from "../domain/types";
import { addDays, lastYearStart, localDate, monthsOfYear, weeksOfYear, yearStart } from "../domain/weeks";
import type { Clock, DealQuery, DiscountReadRepository, TopEmailsQuery } from "./ports";

/** How many of a store's best weeks (one email each), and of its biggest dollar-off weeks, the store page shows. */
export const TOP_EMAILS = 5;
export const TOP_DOLLAR_OFF = 3;

/** One year of each store's best discounts. `years` are the ones to choose from; after `today` nothing has happened yet. */
export type HistoryResult = { year: string; years: string[]; today: string; stores: StoreHistory[] };
/** One week's or month's emails; key is the week's Monday or the month. */
export type DetailsResult = { period: Period; key: string; companies: CompanyWeek[] };
/** The biggest offers emailed from `from` through `to` (YYYY-MM-DD, today included). */
export type StandoutsResult = { from: string; to: string; offers: Standout[] };

export type UseCases = ReturnType<typeof makeUseCases>;

export function makeUseCases(repo: DiscountReadRepository, clock: Clock) {
  /** Reads the time zone from the database: call it once per request and pass the date on. */
  const today = async () => localDate(clock.now(), await repo.timeZone());
  /**
   * The site lists every store with a percentage discount this year or last, so one that hasn't
   * emailed since Jan 1 keeps its page and its history. Its figures are still this year's.
   */
  const listedSince = (now: string) => lastYearStart(now);
  const names = async (since: string) => new Map((await repo.companies(since)).map((c) => [c.id, c.name]));
  /** Where to look up names for a period: from its start or the listing's, so a store quiet in it keeps its name. */
  const nameSince = (from: string, now: string) => (from < listedSince(now) ? from : listedSince(now));

  /** Every listed store, most emails first, with this year summed up. One query for all their deals. */
  const everyStore = async (now: string): Promise<(Company & { stats: StoreStats })[]> => {
    const since = yearStart(now);
    const weeks = weeksOfYear(now);
    const [deals, companies] = await Promise.all([repo.storeDeals(since), repo.companies(listedSince(now))]);
    const byStore = new Map<string, StoreDealRow[]>();
    for (const row of deals) {
      const rows = byStore.get(row.companyId);
      if (rows) rows.push(row);
      else byStore.set(row.companyId, [row]);
    }
    return companies.map((c) => ({ ...c, stats: storeStats(byStore.get(c.id) ?? [], weeks) }));
  };

  return {
    /** Companies that sent a percentage discount this year or last, most emails first. */
    async getCompanies(): Promise<Company[]> {
      return repo.companies(listedSince(await today()));
    },

    /**
     * One year's best percentage discount per month, and per week within each month, for each
     * company. The newest year these companies have an offer in when `year` isn't one of them.
     */
    async getHistory({ companyIds, year: asked }: { companyIds: string[]; year?: string }): Promise<HistoryResult> {
      const now = await today();
      if (companyIds.length === 0) return { year: now.slice(0, 4), years: [], today: now, stores: [] };
      const years = await repo.years(companyIds);
      const newest = years[years.length - 1] ?? now.slice(0, 4);
      const year = asked && years.includes(asked) ? asked : newest;

      const from = `${year}-01-01`;
      const [companyNames, offers] = await Promise.all([
        names(nameSince(from, now)),
        repo.offers({ companyIds, from, to: `${Number(year) + 1}-01-01` }),
      ]);
      const stores = companyIds.map((id) => ({
        id,
        name: companyNames.get(id) ?? id,
        ...storeHistory(offers.filter((o) => o.companyId === id)),
      }));
      return { year, years, today: now, stores };
    },

    /**
     * One store's year: its best and typical discounts, how often it sends one,
     * month by month, its best weeks (one email each) and its other offers. Null for a store
     * with no percentage discount this year or last (the same stores the picker lists).
     */
    async getStoreProfile({ companyId }: { companyId: string }): Promise<StoreProfile | null> {
      const now = await today();
      const since = yearStart(now);
      const name = (await names(listedSince(now))).get(companyId);
      if (name === undefined) return null;

      const top = async (kind: TopEmailsQuery["kind"], limit: number) =>
        (await repo.topEmails({ companyId, since, kind, limit })).map(toStoreEmail);
      const [rows, topEmails] = await Promise.all([repo.storeDeals(since, companyId), top("percent_off", TOP_EMAILS)]);
      const weeks = weeksOfYear(now);
      const other = otherOffers(rows);

      return {
        id: companyId,
        name,
        weeks,
        ...storeStats(rows, weeks),
        months: monthlyBests(rows, monthsOfYear(now)),
        topEmails,
        dollarOff: {
          emails: other.dollarOffEmails,
          typical: other.typicalDollarOff,
          top: other.dollarOffEmails ? await top("amount_off", TOP_DOLLAR_OFF) : [],
        },
        freeShippingEmails: other.freeShippingEmails,
        bogoEmails: other.bogoEmails,
      };
    },

    /**
     * Every store with a percentage discount this year or last, this year summed up in one row each,
     * most emails first. One query for all stores' deals, then the same statistics
     * as a store's page.
     */
    async getStoreTable(): Promise<StoreRow[]> {
      return (await everyStore(await today())).map(({ stats, ...c }) => ({
        id: c.id,
        name: c.name,
        emails: c.emails,
        weeksSoFar: stats.weeksSoFar,
        weeksWithDeal: stats.weeksWithDeal,
        typical: stats.typical,
        bestFlat: stats.bestFlat?.value ?? null,
        bestUpTo: stats.bestUpTo?.value ?? null,
        lastDeal: stats.lastDeal,
      }));
    },

    /**
     * The biggest percentage discounts of the last 7 days (today included), one per
     * store, each next to that store's typical week. Uses the same statistics as the
     * all-stores table and the store pages, so "usually" always agrees with them.
     * The window doesn't reach back into last year, whose weeks this year's figures don't count.
     */
    async getStandouts(): Promise<StandoutsResult> {
      const now = await today();
      const window = addDays(now, -(STANDOUT_DAYS - 1));
      const from = window < yearStart(now) ? yearStart(now) : window;
      const [stores, recent] = await Promise.all([everyStore(now), repo.recentDeals(from)]);
      return { from, to: now, offers: standouts(stores, recent) };
    },

    /** Every percentage discount the companies emailed in one week (Monday start), one month, or a week's days in a month. */
    async getDetails(query: DealQuery): Promise<DetailsResult> {
      const [period, key]: [Period, string] = query.week !== undefined ? ["week", query.week] : ["month", query.month];
      if (query.companyIds.length === 0) return { period, key, companies: [] };
      const since = yearStart(query.month ?? key); // the year being looked at, not always this one
      const now = await today();
      const [deals, companyNames] = await Promise.all([repo.details(query), names(nameSince(since, now))]);
      return { period, key, companies: groupWeek(query.companyIds, companyNames, deals) };
    },
  };
}
