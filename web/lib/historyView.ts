// Where the discount history is: a year, the month whose weeks are shown, and an open week. It's kept in
// the page's address (?year=2026, ?month=2026-03, ?month=2026-03&week=2026-03-09), so a reload, a
// shared link and coming back from another page all land on the same view.

import type { StoreHistory } from "@/core/domain/types";
import { isIsoDate, isIsoMonth, monthOf, weekStartInMonth } from "@/core/domain/weeks";

/** What's left out is the newest year and the month it opens on. A month carries its year, and a week needs its month. */
export type HistoryView = { year?: string; month?: string; week?: string };

const KEYS = ["year", "month", "week"] as const;

/** Reads the view from the address. Anything malformed is dropped, not guessed at. */
export function parseHistoryView(params: { get(key: string): string | null }): HistoryView {
  const month = params.get("month") ?? "";
  if (isIsoMonth(month)) {
    const week = params.get("week") ?? "";
    const inMonth = isIsoDate(week) && monthOf(week) === month && weekStartInMonth(week) === week;
    return { year: month.slice(0, 4), month, ...(inMonth ? { week } : {}) };
  }
  const year = params.get("year") ?? "";
  return /^\d{4}$/.test(year) ? { year } : {};
}

/** A year's last month that has started: the current one, or December of a year that's over. */
export function latestMonth(year: string, today: string): string {
  const current = monthOf(today);
  return current.startsWith(year) ? current : `${year}-12`;
}

type Weeks = Pick<StoreHistory, "weeks">;

/** The newest week with a discount, by its first day; only this month's, if there is one. */
function newestWeek(stores: Weeks[], month = ""): string | undefined {
  const keys = stores.flatMap(({ weeks }) => Object.keys(weeks).filter((key) => weeks[key] && key.startsWith(month)));
  return keys.sort().at(-1);
}

/** Whether a store has a discount in the week with this day. */
const hasOffer = (stores: Weeks[], day: string) => stores.some(({ weeks }) => weeks[weekStartInMonth(day)]);

/**
 * The month a year opens on: the one with `day` (the offer a store was picked for), or the newest with
 * a discount from these stores, so a new month isn't empty until its first email.
 */
export function openingMonth(stores: Weeks[], year: string, today: string, day?: string): string {
  if (day?.startsWith(year) && hasOffer(stores, day)) return monthOf(day);
  const week = newestWeek(stores);
  return week ? monthOf(week) : latestMonth(year, today);
}

/** Which emails open by themselves: the offer's a store was picked by, the month's newest, or none after a week was closed. */
export type AutoOpen = "offer" | "newest" | "closed";

/**
 * The week whose emails open by themselves: with "offer", the one with `day`. Otherwise the month's newest
 * with a discount from the store added last, or from any store if that one has none this month.
 */
export function openingWeek(stores: Weeks[], month: string, open: AutoOpen, day?: string): string | undefined {
  if (open === "closed") return undefined;
  if (open === "offer" && day && monthOf(day) === month && hasOffer(stores, day)) return weekStartInMonth(day);
  return newestWeek(stores.slice(-1), month) ?? newestWeek(stores, month);
}

/** The month whose weeks to show: the address's, if it's in the year shown and has started, or the opening one. */
export function shownMonth(view: HistoryView, year: string, today: string, opening: string): string {
  return view.month?.startsWith(year) && view.month <= latestMonth(year, today) ? view.month : opening;
}

/** The same view without what the history shows anyway, so the address stays short. */
export function shortView(view: HistoryView, newestYear: string, opening: string): HistoryView {
  const year = view.month?.slice(0, 4) ?? view.year;
  if (!year || view.week || (view.month && view.month !== opening)) return view;
  return year === newestYear ? {} : { year };
}

/** The same address, showing another view. Its other parameters stay as they are. */
export function withHistoryView(href: string, view: HistoryView): string {
  const [path, search = ""] = href.split("?");
  const params = search.split("&").filter((p) => p && !KEYS.some((key) => p.startsWith(`${key}=`)));
  if (view.month) {
    params.push(`month=${view.month}`);
    if (view.week) params.push(`week=${view.week}`);
  } else if (view.year) {
    params.push(`year=${view.year}`);
  }
  return params.length ? `${path}?${params.join("&")}` : path;
}
