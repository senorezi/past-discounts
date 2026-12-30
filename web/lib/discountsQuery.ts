// The Discounts tab's address: which store is shown: /?stores=gap.com. Links with upTo=0, from when "up to"
// offers could be turned off (until 2026-12-28), still open, with those offers counted.
// "stores" is plural because it could name up to 5 until 2026-12-28; those links still open, on the first one.

import { DISCOUNTS } from "@/lib/routes";

const DOMAIN = /^[a-z0-9.-]{1,100}$/;

/** "Gap.com, jcrew.com,,gap.com,<x>" -> ["gap.com", "jcrew.com"]: lowercased, deduplicated, junk dropped. */
export function parseStores(value: string | null): string[] {
  if (!value) return [];
  const ids = value
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => DOMAIN.test(s));
  return [...new Set(ids)];
}

/** The tab's address for a store; just / when none is picked. */
export function discountsHref(storeId?: string): string {
  return storeId ? `${DISCOUNTS}?stores=${encodeURIComponent(storeId)}` : DISCOUNTS;
}
