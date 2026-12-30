// The discount history: each month's and each week's best percentage discount for one store,
// keeping "no percentage" apart from "nothing on record".

import { isBetter } from "./rules";
import type { StoreHistory, WeekPoint } from "./types";
import { monthOf, weekStartInMonth } from "./weeks";

/** One published offer of any kind, with just what the history needs. */
export type OfferRow = {
  companyId: string;
  localDate: string;
  kind: string;
  value: number | null;
  upTo: boolean;
};

/** One store's offers as months and weeks. An offer without a percentage still shows the store emailed. */
export function storeHistory(offers: OfferRow[]): Pick<StoreHistory, "months" | "weeks"> {
  const months: Record<string, WeekPoint | null> = {};
  const weeks: Record<string, WeekPoint | null> = {};
  for (const offer of offers) {
    const point =
      offer.kind === "percent_off" && offer.value !== null ? { value: offer.value, upTo: offer.upTo } : null;
    for (const [best, key] of [
      [months, monthOf(offer.localDate)],
      [weeks, weekStartInMonth(offer.localDate)],
    ] as const) {
      if (point && isBetter(point, best[key] ?? undefined)) best[key] = point;
      else best[key] ??= null;
    }
  }
  return { months, weeks };
}
