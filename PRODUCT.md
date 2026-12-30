# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Shoppers timing a purchase. Someone is about to buy from a particular store and wants to know whether a bigger sale is likely soon: should they buy now or wait? They arrive with one to a few stores in mind, not to browse deals in general.

## Product Purpose

Past Discounts (https://pastdiscounts.carlcastillo.dev) shows the best percentage discount each store advertised by email, week by week, since the start of the year. Success: a visitor can tell how often a store runs a sale and how deep it usually goes, and so judge whether today's offer is a good one.

## Positioning

A store's **sale rhythm**, measured from a year of its real promotional emails. Deal sites show what's on sale now; this shows the history behind it, so "is 30% off good for this store?" has an answer. The current week matters as the latest point on that history, not as a deals feed: the home page's biggest offers this week, from stores with at least 5 weeks of discounts, are one click from that store's history on the chart.

## Operating Context

- Two tabs. **Discounts**: visitors look at one store at a time; the store with the week's biggest offer is shown when the page opens, and the address keeps the choice for reloads and shared links. Above the store search, **Biggest offers this week** lists the 6 biggest percentage discounts of the last 7 days; clicking an offer shows its store below, and clicking the store's name opens its page. **Stores**: one store's year at a glance: three figures (typical week, best, weeks with a discount), its discount history, how often it reached each level, its best weeks as one-line rows that open in place, and its other offers (dollar-off with their sentences, free shipping, BOGO counts). Method notes sit in one closed "How these are counted".
- They read the discount history, bars or a table: a year by month, with the chosen month by week under it, then a week's emails. The best month or week stands out, and on a store's page the heading says which it is.
- Picking a store or a month opens its newest week of emails; they can open any other week. Each email shows: the best offer (exact or "up to") and what it's on, any condition (a code, a store card), subject, day received, and the email's other offers. The sentences they came from open on request.
- Data comes from one mailbox subscribed to store newsletters. A script reads new promotional emails each day at 6:00 AM Eastern, detects discounts with fixed rules (no AI), and publishes a redacted copy to the site.
- Pages: Discounts (`/`), Stores (`/stores`: every store in a sortable table; `/stores/<domain>`: one store), About (`/about`), Privacy (`/privacy`), and a footer on every page. A slim line at the top links to the owner's portfolio, https://carlcastillo.dev; Past Discounts is one of its projects.

## Capabilities and Constraints

- Only percentage discounts are charted. A store's page also lists its dollar-off offers (always with the sentence they came from, since amounts range from $1 to $8,000 and often need a minimum order) and counts its free shipping and BOGO emails. Gift-with-purchase isn't detected.
- Weeks start on Monday, Eastern time. A week or month with no email from a store says "No offers on record", even if the store had a sale.
- Scopes (Sitewide, Sale items, Select items) and categories (Apparel, Home, Travel, …) are guesses from the email's wording. A category marked "Probably" was inferred from what the store usually sells. Conditions (With code, Store card, Members, …) are read the same way, and some are missed. An offer with a condition still counts in the charts.
- "Up to" offers are a best case. They always count, and are drawn and worded differently from exact ones.
- Only stores with at least 3 published emails appear. Personal details are removed from everything shown, and full emails are never published.
- Terminology: "store" or "company" (one per sender domain), "deal" or "discount", "up to" offers, "exact" (an offer that isn't "up to"), "discount history".

## Brand Commitments

- Name: **Past Discounts**.
- Voice: plain, factual, and candid about limits. The About page lists what the data can get wrong, and the footer on every page says "Deals as advertised by email. Check the store's site for current terms."
- Not affiliated with any store shown. Store names belong to their owners.

## Evidence on Hand

- Real data: about 23,700 promotional emails since 2026-01-01 and about 20,000 percentage discounts (as of 2026-12-04), served from a redacted public database.
- No testimonials, user counts, press or partnerships exist. Don't invent them.

## Product Principles

1. **History answers the question.** The year of weekly data is the product. Design for comparing a store's past offers, not for promoting today's.
2. **Honest about what the data is.** Deals are as advertised by email. Guesses are labeled as guesses, and caveats stay visible, never buried.
3. **Private by construction.** No accounts, ads, analytics or cookies. Nothing personal from the mailbox reaches the page.
4. **Every view has an accessible equal.** The table carries the same numbers as the chart, and nothing is conveyed by color alone.

## Accessibility & Inclusion

WCAG 2.2 AA. Color contrast, full keyboard use and screen-reader support are required. The store colors are a palette checked for color-blind readability. Four of the five are low-contrast on white, so the table view is the required alternative to the chart, and stores must not depend on color alone to be told apart (each row of bars has its store's name).
