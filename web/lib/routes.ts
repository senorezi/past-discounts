// Where each page lives. Pages build their links from here, discountsHref or storeHref;
// tests/lib/links.test.ts fails on a path written by hand.

/** Discounts, the page the site opens on. Its tab was called Compare until 2026-12-28. */
export const DISCOUNTS = "/";

/** The Stores tab; one store's page is storeHref(id). */
export const STORES = "/stores";

export const ABOUT = "/about";

/** Also the privacy policy the Gmail sign-in app links to, through pastdiscounts.com/privacy. */
export const PRIVACY = "/privacy";

/** The portfolio site this project belongs to; the slim line at the top links to it. */
export const PORTFOLIO_URL = "https://carlcastillo.dev";

/** Where every page was from 2026-12-16 until the site got its own address; next.config.ts redirects it to the root. */
export const OLD_BASE = "/past-discounts";

/** The old Dividend Calculator's path, and where it went on 2026-12-26: its own site, as Dividend Tracker. */
export const DIVIDEND_CALCULATOR = "/dividend-calculator";
export const DIVIDEND_TRACKER = "https://dividends.carlcastillo.dev";
