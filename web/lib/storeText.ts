// The store page's words, written from the numbers. Short, plain and factual:
// the figures and pictures carry the numbers, the words only what they can't say.
// No verdicts ("great deal"), no predictions.

import type { LadderStep, StoreProfile } from "@/core/domain/types";
import { weekOf, weeksBetween } from "@/core/domain/weeks";
import { formatWeek, plural } from "./format";

/** Weeks without a deal after which the header says how long it's been. */
const QUIET_WEEKS = 4;

/**
 * The one line under the store's name: what the page is based on, plus the single
 * thing the figures can't show (nothing this year, too few weeks, or a long quiet spell).
 */
export function storeLine(p: StoreProfile): string {
  const base = `Based on ${plural(p.weeksSoFar, "week")} of emails since Jan 1.`;

  if (p.weeksWithDeal === 0) return `${base} No percentage discount this year.`;
  if (!p.enough) {
    return `${base} Only ${plural(p.weeksWithDeal, "week")} with a percentage discount, too few to say what’s typical.`;
  }
  const lastWeek = p.weeks[p.weeks.length - 1];
  if (p.lastDeal && lastWeek) {
    const quiet = weeksBetween(weekOf(p.lastDeal), lastWeek);
    if (quiet >= QUIET_WEEKS) return `${base} None since ${formatWeek(p.lastDeal)}, ${quiet} weeks ago.`;
  }
  return base;
}

/** The "Best" figure: the best exact discount, with a higher "up to" offer as its note. */
export function bestFigure(p: StoreProfile): { value: string; note: string } {
  const { bestFlat, bestUpTo } = p;
  if (bestFlat) {
    const upTo = bestUpTo && bestUpTo.value > bestFlat.value ? ` · up to ${bestUpTo.value}%` : "";
    return { value: `${bestFlat.value}%`, note: `exact${upTo}` };
  }
  if (bestUpTo) return { value: `${bestUpTo.value}%`, note: "only “up to” offers" };
  return { value: "—", note: "none this year" };
}

/** The note under "Weeks with a discount": "every week", or its longest gap and latest week. */
export function weeksNote(p: StoreProfile): string {
  if (p.weeksWithDeal === 0) return "none this year";
  if (p.weeksWithDeal === p.weeksSoFar) return "every week";
  return [
    p.longestGap ? `longest gap ${plural(p.longestGap, "week")}` : null,
    p.lastDeal ? `latest ${formatWeek(p.lastDeal)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One ladder row: weeks whose best offer reached `atLeast`, and whether the typical week sits on it. */
export type LadderRow = LadderStep & { typical: boolean };

/**
 * The ladder without repeats. Levels with the same count say the same thing, so each
 * run of equal counts shows once, at its highest level ("50% or more: 49 of 49" covers
 * 10% to 50%); the first level no week reached ends it. The typical week's tag goes on
 * the highest row at or below it.
 */
export function ladderRows(p: StoreProfile): LadderRow[] {
  const rows: LadderStep[] = [];
  for (const step of p.ladder) {
    const last = rows[rows.length - 1];
    if (last && last.weeks === 0) break; // stop at the first level no week reached ("80% or more: none")
    if (last && last.weeks === step.weeks) rows[rows.length - 1] = step;
    else rows.push(step);
  }

  const typicalAt =
    p.typical === null ? -1 : rows.reduce((at, r, i) => (r.atLeast <= p.typical! ? i : at), -1);
  return rows.map((r, i) => ({ ...r, typical: i === typicalAt }));
}
