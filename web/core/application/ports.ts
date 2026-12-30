// What the use cases need from the outside world. infrastructure/ implements these.

import type { OfferRow } from "../domain/history";
import type { WeekDealRow } from "../domain/rules";
import type { StoreDealRow } from "../domain/storeStats";
import type { Company } from "../domain/types";

/** Which percentage discounts to read. Dates are YYYY-MM-DD in the site's time zone, months YYYY-MM. */
export type DealQuery = { companyIds: string[] } & PeriodQuery;

/** One week, one month, or (with both) only the week's days in that month. */
export type PeriodQuery = { week: string; month?: string } | { week?: undefined; month: string };

/** Offers of every kind from `from` up to, not including, `to`. */
export type OffersQuery = { companyIds: string[]; from: string; to: string };

/** Which of a store's emails to highlight: each week's best deal of one kind, best weeks first. */
export type TopEmailsQuery = {
  companyId: string;
  since: string;
  kind: "percent_off" | "amount_off";
  limit: number;
};

export type TopEmailRow = WeekDealRow & { week: string };

/** The public database, read-only. Every read is a round trip, so ask once and share the answer. */
export interface DiscountReadRepository {
  /** The time zone the database's dates and weeks are in. */
  timeZone(): Promise<string>;
  /** Companies with a percentage discount since a date, with their count of such emails. */
  companies(since: string): Promise<Company[]>;
  /** The years any of these companies has an offer in, oldest first. */
  years(companyIds: string[]): Promise<string[]>;
  offers(query: OffersQuery): Promise<OfferRow[]>;
  /** The period's deals, sorted best first: value, then exact before "up to", then oldest email first. */
  details(query: DealQuery): Promise<WeekDealRow[]>;
  /** Every deal of every kind since a date, for one store or (without companyId) all of them. */
  storeDeals(since: string, companyId?: string): Promise<StoreDealRow[]>;
  /**
   * One row per week: the week's best deal of the kind and its email (the newest
   * on a tie). Sorted by value, then exact before "up to", then newest first.
   * Dollar amounts count only with their sentence or in the subject.
   */
  topEmails(query: TopEmailsQuery): Promise<TopEmailRow[]>;
  /** Every store's percentage discounts since a date (YYYY-MM-DD), each with its email. */
  recentDeals(from: string): Promise<TopEmailRow[]>;
}

export interface Clock {
  now(): Date;
}
