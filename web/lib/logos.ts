// Store logos: files in public/logos/, collected by scripts/collect-logos.mjs, which also writes the list.

import withLogo from "./logos.json";

const known = new Set<string>(withLogo);

/** The store's logo, or null when it has none and shows its first letter instead. */
export function logoSrc(storeId: string): string | null {
  return known.has(storeId) ? `/logos/${storeId}.webp` : null;
}

/** "Brooklinen" -> "B". */
export function initial(name: string): string {
  return (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase();
}
