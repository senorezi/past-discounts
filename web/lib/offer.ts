// An offer in a few words: how much, on what, and what you have to do to get it.

import type { DealDetail } from "@/core/domain/types";
import { categoryLabel } from "@/lib/categories";

type Amount = Pick<DealDetail, "value" | "upTo" | "rawText">;
type Named = Pick<DealDetail, "scope" | "items" | "categories">;

/** Display names for the condition keys set by the scraper (ingest/src/tracker/domain/conditions.py). */
const CONDITION_LABELS: Record<string, string> = {
  code: "With code",
  store_card: "Store card",
  sign_up: "Sign-up offer",
  first_order: "First order",
  members: "Members",
  app: "In the app",
  bogo: "Buy one, get one",
  multi_buy: "Buy several",
  min_spend: "Minimum spend",
};

/** Unknown keys are left out: a raw key means nothing to a reader. */
export function conditionLabels(conditions: string[]): string[] {
  return conditions.flatMap((key) => CONDITION_LABELS[key] ?? []);
}

/** The percentage as the email gives it: "30–70%", "Up to 60%", "Extra 25%", "40%". */
export function offerAmount({ value, upTo, rawText }: Amount): string {
  const range = rawText.match(/(\d{1,2})\s?%?\s*[-–]\s*(\d{1,2})\s?%/);
  if (range) return `${range[1]}–${range[2]}%`;
  if (upTo) return `Up to ${value}%`;
  return /\bextra\b/i.test(rawText) ? `Extra ${value}%` : `${value}%`;
}

/** "KITCHEN ORGANIZATION" -> "Kitchen organization", "women's shoes" -> "Women's shoes". */
function sentenceCase(name: string): string {
  const calm = name === name.toUpperCase() ? name.toLowerCase() : name;
  return calm.charAt(0).toUpperCase() + calm.slice(1);
}

/** What the offer is on: "Artificial trees", "Select cashmere", "Sitewide". Null when the email doesn't say. */
export function offerName({ scope, items, categories }: Named): string | null {
  if (items) {
    // "Select" is a limit worth keeping, unless the name already has it.
    if (scope !== "select" || /\bselect\b/i.test(items)) return sentenceCase(items);
    return `Select ${items === items.toUpperCase() ? items.toLowerCase() : items}`;
  }
  if (scope === "sitewide") return "Sitewide";
  if (scope === "sale") return "Sale items";
  const named = categories.filter((c) => !c.fromSender).map((c) => categoryLabel(c.key));
  if (named.length > 0) return named.join(", ");
  return scope === "select" ? "Select items" : null;
}

/** "Probably Apparel", when the email names nothing and the store mostly sells one kind of thing. */
export function offerGuess(deal: Named): string | null {
  const guessed = deal.categories.filter((c) => c.fromSender).map((c) => categoryLabel(c.key));
  return offerName(deal) === null && guessed.length > 0 ? `Probably ${guessed.join(", ")}` : null;
}

export type OfferPill = { amount: string; detail: string | null };

/**
 * An email's other offers as pills. The ones that say what they're for come first, in their own
 * order; the same words twice are one pill.
 */
export function offerPills(deals: DealDetail[]): OfferPill[] {
  const pills = new Map<string, OfferPill>();
  for (const deal of deals) {
    // "Your next order" for signing up is read as sitewide, but signing up is what it's about.
    const onlyOnce = deal.items === null && deal.conditions.some((c) => c === "sign_up" || c === "first_order");
    const name = onlyOnce ? null : offerName(deal);
    const detail = [name, ...conditionLabels(deal.conditions)].filter(Boolean).join(" · ") || null;
    const pill = { amount: offerAmount(deal), detail };
    pills.set(`${pill.amount}|${detail?.toLowerCase()}`, pill);
  }
  const all = [...pills.values()];
  return [...all.filter((p) => p.detail), ...all.filter((p) => !p.detail)];
}
