// Dates as YYYY-MM-DD strings in the site's time zone. Weeks start on Monday.

/** Today's date in a time zone, as YYYY-MM-DD. */
export function localDate(now: Date, timeZone: string): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Jan 1 of the year a date is in. */
export function yearStart(day: string): string {
  return `${day.slice(0, 4)}-01-01`;
}

/** Jan 1 of the year before a date's. */
export function lastYearStart(day: string): string {
  return `${Number(day.slice(0, 4)) - 1}-01-01`;
}

function toUtcDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** A date some days later (or earlier, with a negative count). */
export function addDays(day: string, days: number): string {
  const d = toUtcDate(day);
  d.setUTCDate(d.getUTCDate() + days);
  return toDay(d);
}

/** The Monday on or before a date. */
export function weekOf(day: string): string {
  const d = toUtcDate(day);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return toDay(d);
}

/** Every Monday from the week containing Jan 1 through the week containing `today`. */
export function weeksOfYear(today: string): string[] {
  const weeks: string[] = [];
  const end = toUtcDate(today);
  for (const d = toUtcDate(weekOf(yearStart(today))); d <= end; d.setUTCDate(d.getUTCDate() + 7)) {
    weeks.push(toDay(d));
  }
  return weeks;
}

/** Whole weeks from one Monday to a later one (0 for the same week). */
export function weeksBetween(from: string, to: string): number {
  return Math.round((toUtcDate(to).getTime() - toUtcDate(from).getTime()) / (7 * 24 * 60 * 60 * 1000));
}

/** The month a date is in, as YYYY-MM. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** The days of a month as a half-open range: "2026-11" -> from "2026-11-01" to "2026-12-01". */
export function monthRange(month: string): { from: string; to: string } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { from: `${month}-01`, to: `${next}-01` };
}

/** Some days in a row, both ends included. */
export type DayRange = { from: string; to: string };

/**
 * The Monday weeks of a month, cut at its edges: March 2026 is Mar 1, Mar 2-8, … Mar 30-31.
 * Cutting them keeps a month and its weeks in agreement, because the days belong to that month only.
 */
export function weeksOfMonth(month: string): DayRange[] {
  const { from, to: nextMonth } = monthRange(month);
  const last = addDays(nextMonth, -1);
  const weeks: DayRange[] = [];
  for (let start = from; start <= last; ) {
    const sunday = addDays(weekOf(start), 6);
    weeks.push({ from: start, to: sunday < last ? sunday : last });
    start = addDays(sunday, 1);
  }
  return weeks;
}

/** The first day of a date's week within its month: its Monday, or the 1st when that Monday is in the month before. */
export function weekStartInMonth(day: string): string {
  const monday = weekOf(day);
  const first = `${monthOf(day)}-01`;
  return monday < first ? first : monday;
}

/** A real month written as YYYY-MM. */
export function isIsoMonth(value: string): boolean {
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value);
}

/** Every month from January through the month containing `today`, as YYYY-MM. */
export function monthsOfYear(today: string): string[] {
  const year = today.slice(0, 4);
  const last = Number(today.slice(5, 7));
  return Array.from({ length: last }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
}

/** A real calendar date written as YYYY-MM-DD, from the year 1000 on (Postgres has no year 0). */
export function isIsoDate(value: string): boolean {
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtcDate(value).getTime()) && toDay(toUtcDate(value)) === value;
}
