// How dates, discounts and links are written on the site.

import { STORES } from "@/lib/routes";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2026-11-30" -> "Nov 30" (or "Nov 30, 2026"). Works for any YYYY-MM-DD date, not just Mondays. */
export function formatWeek(day: string, withYear = false): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}${withYear ? `, ${y}` : ""}`;
}

/** "2026-11" -> "Nov" (or "November"). */
export function formatMonth(month: string, long = false): string {
  const m = Number(month.slice(5, 7));
  return long ? MONTHS_LONG[m - 1] : MONTHS[m - 1];
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "2026-11-30" -> "Mon, Nov 30". From the date itself, so it's the same day in every visitor's time zone. */
export function formatDay(day: string): string {
  return `${WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()]}, ${formatWeek(day)}`;
}

/** "$1,250": whole dollars without cents, cents when there are some. */
export function formatDollars(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** "1 week", "3 weeks". */
export function plural(n: number, word: string): string {
  return `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
}

/** The store page's address. */
export function storeHref(id: string): string {
  return `${STORES}/${encodeURIComponent(id)}`;
}

/** "Nov 30", with the year only when it isn't `year`: "Dec 29, 2025" for the week Jan 1 falls in. */
export function formatDayIn(day: string, year: string): string {
  return formatWeek(day, day.slice(0, 4) !== year);
}
