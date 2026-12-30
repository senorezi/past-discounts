// What the dashboard shows. These are also the API's response shapes, so the
// client components import them (as types only).

export type Company = { id: string; name: string; emails: number };

export type WeekPoint = { value: number; upTo: boolean };

/** What the details are for: a week (keys are Mondays, YYYY-MM-DD) or a month (YYYY-MM). */
export type Period = "week" | "month";

/**
 * One store's year for the discount history. Each value is one of three things, never mixed up:
 * the best percentage discount; null when the store emailed offers but none with a
 * percentage; and no key at all when no offer is on record.
 */
export type StoreHistory = {
  id: string;
  name: string;
  /** By month, YYYY-MM. */
  months: Record<string, WeekPoint | null>;
  /** By week within its month, keyed by its first day there (see weeksOfMonth). */
  weeks: Record<string, WeekPoint | null>;
};

/** What a discount applies to, from the email's wording. "category" means named categories only. */
export type DealScope = "sitewide" | "sale" | "select" | "category" | null;

/** fromSender: guessed from what the store usually sells, because the offer names nothing. */
export type DealCategory = { key: string; fromSender: boolean };

/** The sentence around a discount, split for highlighting. Personal details are already removed. */
export type DealContext = { before: string; match: string; after: string };

export type DealDetail = {
  value: number;
  upTo: boolean;
  rawText: string;
  context: DealContext | null;
  inSubject: boolean;
  scope: DealScope;
  /** What the offer names, e.g. "tailored styles". */
  items: string | null;
  categories: DealCategory[];
  /** What it takes to get it, as the scraper's keys: "code", "store_card", ... (see lib/offer.ts). */
  conditions: string[];
};

export type EmailDetail = {
  id: number; // the public database's id; changes when it's rebuilt
  receivedAt: string;
  /** The day it arrived in the site's time zone, YYYY-MM-DD: the day that decides its week and month. */
  day: string;
  subject: string;
  deals: DealDetail[];
};

export type CompanyWeek = { id: string; name: string; emails: EmailDetail[] };

/** A store's highest discount of one kind (exact or "up to"): how many weeks reached it, and the latest. */
export type Peak = { value: number; weeks: number; lastWeek: string };

/** How many weeks' best discount reached a level: "30% or more in 35 weeks". */
export type LadderStep = { atLeast: number; weeks: number };

/** A store's best percentage discount in one month, and how many emails had one. */
export type MonthBest = { month: string; best: WeekPoint | null; emails: number };

/** One email with one deal (its week's best), for the store page's highlights. */
export type StoreEmail = EmailDetail & { week: string };

/** A store's year of percentage discounts, summed up. Dates are YYYY-MM-DD, weeks their Monday. */
export type StoreStats = {
  weeksSoFar: number;
  weeksWithDeal: number;
  lastDeal: string | null;
  /** Most weeks in a row without a percentage discount, between two weeks that had one. */
  longestGap: number | null;
  bestFlat: Peak | null;
  bestUpTo: Peak | null;
  /** Enough weeks with a deal to call anything typical; when false, typical, quietest and ladder are empty. */
  enough: boolean;
  /** The median weekly best (the lower middle on an even count, so it's a value that happened). */
  typical: number | null;
  quietest: (WeekPoint & { week: string }) | null;
  ladder: LadderStep[];
  /** The weekly best, keyed by week; weeks without a deal are missing. */
  points: Record<string, WeekPoint>;
};

export type DollarOff = {
  emails: number;
  /** Median flat dollar amount; null under the minimum number of deals. */
  typical: number | null;
  top: StoreEmail[];
};

/** One row of the all-stores table. Percentages are null when there's none (or too few weeks for typical). */
export type StoreRow = {
  id: string;
  name: string;
  emails: number;
  weeksSoFar: number;
  weeksWithDeal: number;
  typical: number | null;
  bestFlat: number | null;
  bestUpTo: number | null;
  lastDeal: string | null;
};

/**
 * One of the biggest percentage discounts of the last few days, next to that store's year:
 * its typical week, and how many weeks this year reached this value.
 */
export type Standout = {
  id: string;
  name: string;
  value: number;
  upTo: boolean;
  typical: number;
  /** Weeks this year whose best offer was this high or higher (this week included). */
  weeksAtLeast: number;
  weeksSoFar: number;
  /** The email with the offer. */
  email: StoreEmail;
};

export type StoreProfile = StoreStats & {
  id: string;
  name: string;
  weeks: string[];
  months: MonthBest[];
  topEmails: StoreEmail[];
  dollarOff: DollarOff;
  freeShippingEmails: number;
  bogoEmails: number;
};
