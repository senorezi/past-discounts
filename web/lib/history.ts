// The discount history's columns and words: what each month or week shows, which one is the best
// time, and how that's said. The chart and the table both draw from here, so they always agree.

import type { StoreHistory, WeekPoint } from "@/core/domain/types";
import { addDays, monthRange, weeksOfMonth, type DayRange } from "@/core/domain/weeks";
import { formatMonth, formatWeek } from "./format";

/** One month of a year, or one week of a month. */
export type Column = DayRange & {
  /** YYYY-MM for a month, the first day for a week: the keys of StoreHistory. */
  key: string;
  /** "Mar", or "Mar 2–8". */
  label: string;
  /** "March", or "March 2–8". */
  name: string;
  /** Hasn't started yet, so it can't have an offer. */
  future: boolean;
};

/** A store's values by column key: its months, or its weeks. */
export type Points = StoreHistory["months"];

export type CellState = "discount" | "no-percentage" | "no-record" | "future";

/** "Mar 2–8", or "Mar 1" for a single day. The days are always in one month. */
export function formatRange({ from, to }: DayRange, long = false): string {
  const start = long ? `${formatMonth(from, true)} ${Number(from.slice(8))}` : formatWeek(from);
  return from === to ? start : `${start}–${Number(to.slice(8))}`;
}

export function monthColumns(year: string, today: string): Column[] {
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    const { from, to } = monthRange(key);
    return {
      key,
      from,
      to: addDays(to, -1),
      label: formatMonth(key),
      name: formatMonth(key, true),
      future: from > today,
    };
  });
}

export function weekColumns(month: string, today: string): Column[] {
  return weeksOfMonth(month).map((week) => ({
    ...week,
    key: week.from,
    label: formatRange(week),
    name: formatRange(week, true),
    future: week.from > today,
  }));
}

export function cellState(column: Column, points: Points): CellState {
  if (column.future) return "future";
  if (!(column.key in points)) return "no-record";
  return points[column.key] ? "discount" : "no-percentage";
}

/** Whether any store has a percentage discount in these columns. */
export function hasDiscount(columns: Column[], stores: Points[]): boolean {
  return columns.some((column) => stores.some((points) => cellState(column, points) === "discount"));
}

/** What to do with a month's weeks, or that none has emails to open: half of all months have no discount. */
export function weeksHint(discounts: boolean, month: string): string {
  return discounts ? "Select a week to see its emails" : `No percentage discounts in ${month}`;
}

/** The highest discount, and every column that reached it. An exact one beats an "up to" of the same size. */
export type Best = { point: WeekPoint; columns: Column[] };

export function bestOf(columns: Column[], points: Points): Best | null {
  let best: Best | null = null;
  for (const column of columns) {
    const point = points[column.key];
    if (!point) continue;
    if (!best || point.value > best.point.value || (point.value === best.point.value && !point.upTo && best.point.upTo)) {
      best = { point, columns: [column] };
    } else if (point.value === best.point.value && point.upTo === best.point.upTo) {
      best.columns.push(column);
    }
  }
  return best;
}

/** "60% off" or "up to 60% off". */
export function offer(point: WeekPoint): string {
  return `${point.upTo ? "up to " : ""}${point.value}% off`;
}

/** Past this many, naming each one stops helping. */
const NAMED = 3;

/** "July and October". */
function listed(columns: Column[]): string {
  const names = columns.map((c) => c.name);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * The answer, as the heading: "November had the biggest discount, up to 85% off." Facts only: it says
 * when the best offer came, not when the next one will.
 */
export function headline(best: Best | null, year: string): string {
  if (!best) return `No percentage discounts in ${year}`;
  const n = best.columns.length;
  if (n > NAMED) return `${n} months reached the biggest discount, ${offer(best.point)}`;
  return `${listed(best.columns)} had the biggest discount, ${offer(best.point)}`;
}

/** One value in words, for the table and for screen readers. */
export function cellText(column: Column, points: Points): string {
  switch (cellState(column, points)) {
    case "discount":
      return offer(points[column.key]!);
    case "no-percentage":
      return "no percentage discount";
    case "no-record":
      return "no offers on record";
    case "future":
      return "not yet";
  }
}
