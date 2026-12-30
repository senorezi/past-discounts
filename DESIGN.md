---
name: Past Discounts
description: The best percentage discount each store advertised by email, week by week.
colors:
  page: "#f9f9f9"
  surface: "#ffffff"
  ink: "#191919"
  ink-muted: "#666666"
  gridline: "#e7e7e7"
  hairline: "rgba(11, 11, 11, 0.1)"
  wash: "rgba(11, 11, 11, 0.05)"
  ledger-blue: "#257de0"
  alert-red: "#dc3c3d"
  page-dark: "#0b0b0b"
  surface-dark: "#191919"
  ink-dark: "#efefef"
  ink-muted-dark: "#9c9c9c"
  gridline-dark: "#303030"
  hairline-dark: "rgba(255, 255, 255, 0.1)"
  wash-dark: "rgba(255, 255, 255, 0.06)"
  ledger-blue-dark: "#338ced"
  series-1: "#257de0"
  series-2: "#f47230"
  series-3: "#00b894"
  series-4: "#f2a600"
  series-5: "#ee7fac"
  series-1-dark: "#338ced"
  series-2-dark: "#e76624"
  series-3-dark: "#00a888"
  series-4-dark: "#d28e05"
  series-5-dark: "#e24d8b"
typography:
  headline:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "24px"
    fontWeight: 600
  title:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 600
  body:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "14px"
    fontWeight: 400
  body-prose:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "13px"
    fontWeight: 400
  caption:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "12px"
    fontWeight: 400
  numeric:
    fontFamily: "system-ui, -apple-system, \"Segoe UI\", sans-serif"
    fontSize: "13px"
    fontWeight: 400
    fontFeature: "\"tnum\""
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  full: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "40px"
components:
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px 20px 12px"
  picker-field:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "4px 8px"
    height: "40px"
  chip:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "0 4px 0 10px"
    height: "28px"
  offer-toggle:
    rounded: "{rounded.md}"
    padding: "4px 8px 8px"
  offer-toggle-active:
    backgroundColor: "{colors.wash}"
  tag:
    textColor: "{colors.ink-muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "1px 8px"
---

# Design System: Past Discounts

## Overview

**Creative North Star: "The Price Ledger"**

A quiet, exact record of what stores offered. The page is gray paper and thin rules, and the only real color on it is the data: each store's best offers, in its own hue. Everything else (picker, footer) is drawn in neutrals so it reads as the ledger's margins, not its entries. Restraint here isn't timidity: a shopper deciding "buy now or wait?" needs to see which month stands out, and anything that competes with it costs them that.

The system is calm and neutral. It uses the device's own system font, a 4/8px spacing rhythm, softly rounded containers and hairline borders. Depth is almost absent: surfaces sit flat on the page, and only things that float above content (the company list) cast a shadow. Light and dark mode follow the visitor's system setting, with a matching set of every color.

Controls are quiet and familiar: a combobox with removable chips, a stepper. They use patterns visitors already know, with thin borders and soft fills, so nothing needs learning and nothing pulls the eye from the chart.

**Key Characteristics:**
- Neutral gray canvas; color belongs to the data
- System font, small sizes (12–16px for nearly everything, 24px page title)
- Hairline borders and tonal fills instead of shadows
- Pill shapes for chips and tags, 8–12px corners for fields and cards
- Tabular figures wherever numbers line up
- Full light and dark sets, chosen by the system

## Colors

A near-colorless neutral system with one blue accent and five categorical store colors that exist only for the data.

### Primary
- **Ledger Blue** (light / dark tokens `ledger-blue`, `ledger-blue-dark`): the single interface accent. Focus rings and links on the prose pages. It's the same blue as store color 1, so it never introduces a hue the chart doesn't already use.

### Neutral
- **Ledger Paper** (`page`, `page-dark`): the page background behind everything.
- **Card White** (`surface`, `surface-dark`): cards, fields, the picker's list, and the sticky table header.
- **Ink** (`ink`, `ink-dark`): primary text and values.
- **Pencil Gray** (`ink-muted`, `ink-muted-dark`): secondary text: subtitles, notes, axis labels, metadata, tags, table row labels.
- **Rule Line** (`gridline`, `gridline-dark`): the bars' baseline and no-record hatch, table row dividers, and separators between emails.
- **Hairline** (`hairline`, `hairline-dark`): 1px borders on cards, fields, emails, tags and the footer rule. Translucent, so it works on any neutral.
- **Wash** (`wash`, `wash-dark`): soft fills for hover, chips, a hovered or selected column, and a selected table row.

### Status
- **Alert Red** (`alert-red`): error messages only ("Couldn't load data"). It has no dark-mode variant yet.

### Data
- **Series 1–5** (`series-1`…`series-5`, with `-dark` variants): blue, orange, green, amber, pink. One per selected store, in that order. They're slots 1–5 of a palette checked for color-blind readability: adjacent pairs stay distinguishable in both modes.

### Named Rules
**The Ink-Only Chrome Rule.** Interface chrome is drawn in neutrals. Ledger Blue is the only accent, and it marks interaction (focus, links, checked state), never decoration.

**The Sticky Slot Rule.** A store keeps its series color while it's selected. A newly added store takes the first free slot, so removing one never recolors the others.

**The Matched Pair Rule.** Every color token has a dark counterpart, and new colors are added as a pair.

## Typography

**Body Font:** the system UI font (`system-ui, -apple-system, "Segoe UI", sans-serif`)

**Character:** whatever the visitor's device uses for its own interface: San Francisco, Segoe UI, Roboto. It reads as a tool, not a publication, and costs nothing to load.

### Hierarchy
- **Headline** (600, 24px): the page title ("Past Discounts", "About", "Privacy"). One per page. The line back to the portfolio above it is 13px and isn't a heading.
- **Title** (600, 16px): card titles. The prose pages' section headings are 17px.
- **Body** (400, 14px): the dashboard's default text: picker input and options, empty and error messages, email subjects (500).
- **Body Prose** (400, 15px, line-height 1.6): About and Privacy, at a measure of 680px (about 75 characters).
- **Label** (400, 13px): card notes, chips, the history's key and notes, offers and their sentences, the table, the footer.
- **Caption** (400, 12px): axis ticks, email metadata, tags, option counts, "more deals" notes.

### Named Rules
**The Tabular Figures Rule.** Numbers that line up use tabular figures (`font-variant-numeric: tabular-nums`): the tables, the figures and the offers.

**The Small Type Rule.** Hierarchy comes from weight (600 vs 400) and color (Ink vs Pencil Gray), not from size jumps. Apart from the page title, sizes stay between 12 and 17px. Two exceptions, both numbers that are the answer on their surface: the values in **Biggest offers this week** and the store page's three figures are 24px/600 tabular (decided 2026-12-06).

## Layout

Every page uses the whole window, with 24px side padding and 40px above (64px below). Over it runs the byline, a slim line back to the portfolio with a hairline under it, the full width of the window; its text lines up with the page's at 24px. Dividend Tracker has the same line. The dashboard stacks: header, then the company picker, then the discount history card. The prose pages narrow the text to 680px.

Width goes to more things side by side, not to longer lines or fatter bars. From 1200px, the discount history card has two columns: the charts (3 parts) and the week's emails (2 parts), with a Rule Line between. From 1440px, the store page's levels and best weeks share a row. The biggest offers are 6 across at most. Sentences stop at 75ch.

Spacing steps are 4, 8, 12, 16, 24 and 40px. Elements inside a row are 6–8px apart, rows 12–16px, sections 24px. The discount history's rows have fixed heights (see Components), and its table is as tall as its rows. The picker grows from 520px toward 760px.

## Elevation & Depth

Flat by default. Cards, fields and emails sit on the page with a hairline border and no shadow. Depth comes from tone instead: Card White on Ledger Paper, and Wash fills for hover and selection. Shadows appear only on layers that float above content.

### Shadow Vocabulary
- **Float** (`box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12)`): the company picker's dropdown list.

### Named Rules
**The Flat Page Rule.** Anything that's part of the page is flat. A shadow means "this is floating over the page", and nothing else gets one.

## Motion

Short, and only where something changes. Content is in place without it: an animation that doesn't run leaves the page complete. No library, no bounce, nothing on scroll.

- **Bars rise** (500ms, `cubic-bezier(0.16, 1, 0.3, 1)`): a newly drawn bar slides up from behind the baseline at full size, its value riding on top, because its height is the information. All bars take the same time. Never one after another, which would suggest a trend.
- **Offer tiles fade in** (400ms ease-out, each 50ms after the one before): Biggest offers this week, when it loads.
- **Dimming** (120ms): the chart goes to 50% while new data loads.
- **Chevron** (120ms ease-out): turns 90° when a best-week row opens.

**The Still Alternative Rule.** Under reduced motion, whatever moves appears in place (bars, chevron). Fades stay: nothing moves in them.

## Shapes

Soft, consistent corners that get rounder as things get smaller and more touchable: 12px for cards, 8px for fields and the dropdown, 6px for small buttons and list options, and fully round pills for chips, tags and the chip's remove button. Borders are always 1px hairlines.

## Components

### Company picker (signature)
A combobox inside a field-styled box (Card White, hairline border, 8px corners, at least 40px tall). The store shown sits inside it as a **chip**: a Wash pill, 28px tall, 13px text, with its color. There's no ×: picking another store replaces it. The focus ring (2px Ledger Blue) wraps the whole field. The suggestion list floats 4px below with the Float shadow. Options have 6px corners, a Wash highlight for the active one, and a Pencil Gray count on the right.

### Discount history (signature)
Bars, never a line: each month's or week's best offer is its own event, not a trend. A fixed 0–100% scale at both levels (208px tall; 180px under 640px). Bars are 32px wide at most, in equal columns on a Rule Line baseline. Each carries its value above it (12px Pencil Gray), so there's no axis, grid or tooltip.

- **The best** bar keeps the store's series color, with a 14px/600 Ink value. Every other bar is a quiet mix of Pencil Gray and Card White.
- **Exact** offers are solid with 3px top corners. **"Up to"** offers are a 3px line at the maximum over a lighter body, with square corners.
- **No percentage** is a short Pencil Gray tick above the baseline. **No record** is a full-height Rule Line hatch, as a map marks what wasn't surveyed. **Not started** is an empty column with a dimmed label.
- **Columns are the controls:** one full-height button each, Wash on hover (pointer devices only), press and selection. The Wash stops at the 100% line, 12px below the store's name. The selected week's label turns Ink, 600.
- **Heading:** on a store's page, the answer in a sentence (Title size). On the Discounts tab, "Highest discount % per month", and the store's logo and name above the bars. Under it, "Select a month to see its weeks".
- **Two charts, one card:** the year by month, a Rule Line, then the shaded month by week. The weeks' heading is the month's name ("July 2026", Title size) with a line under it in 13px Pencil Gray: "Select a week to see its emails", or "No percentage discounts in July 2026". A week starts selected, and a newly chosen month selects its newest one, with its emails beside the charts from 1200px, and under them in a narrower window. One key and one **Show as table** under both.
- **Stepper:** ‹ 2026 › beside the year's heading, 14px, drawn chevrons on 32px buttons (40px under 640px); just ‹ › beside the month's, which already names it. An arrow with nowhere to go fades to 35% and stays focusable. Under 640px the year's heading takes the whole line, and its stepper sits under it, beside the hint.
- **Foot:** one row of 13px Pencil Gray: a short hint, a key listing only the marks on screen, and **Show as table** on the right.

### Store logo
A 20px square tile before a store's name (24px beside the name on its own page), with 4px corners and a hairline border. It's in Biggest offers, the picker's list, the all-stores table, the store page's heading, and the discount history's rows, table and emails. Each file has an opaque background, so nothing changes in dark mode. A store without a logo gets its first letter in Pencil Gray on Wash. **Not** on the picker's chips: those carry the store's line color, which its best bars share, and one mark before a name is enough.

### Offer toggle (Biggest offers this week)
Each tile's number and bar are one button that shows the store below; only the store's name above it opens the store page. No border at rest, so the tile reads as a figure, not a control. Wash fill on hover (pointer devices only) and for the store shown, plus a hairline inset on that one, with 8px corners and a fill that reaches 8px past the text so the number stays lined up with the name. The color swatch by its name matches its bars.

### Cards / Containers
- **Corner Style:** 12px
- **Background:** Card White
- **Shadow Strategy:** none (see Elevation & Depth)
- **Border:** 1px Hairline
- **Internal Padding:** 20px, 12px at the bottom

### Inputs / Fields
- **Focus:** a 2px Ledger Blue outline, inset 1px. Shown for keyboard focus only (`:focus-visible`), so a mouse click on the chart leaves no box.

### Tags
Pencil Gray 12px text in a hairline pill. Only **typical**, on the ladder, uses it.

### Email entry (discount history)
Rows divided by Rule Line, no box, text at 75ch at most. First the best offer in a line: the amount (15px/600 tabular, as the email gives it: "50–75% off"), what it's on (15px/500), and **exact** in 13px Pencil Gray when it isn't "up to". A guess is 13px Pencil Gray and written out ("Probably Apparel"). Then the subject (14px), "Received Tue, Jul 7", and the other offers as pills. **Email text**, a native disclosure in Pencil Gray, holds the sentences, with the discount's words in Ink at 600. An offer the email doesn't name shows its sentence without opening anything.

### Offer pills
Facts read from an email: another offer ("**40–60%** Shoes") or a condition ("Store card"). 13px Ink in a hairline pill, the amount at 600. Corners are 14px, so a name that wraps still looks right. They aren't controls: no fill, no hover. 4 are shown, then an underlined "Show 5 more offers".

### Navigation
**Byline** (`web/app/layout.tsx`): "A project by Carl Castillo · Portfolio ↗", 13px Pencil Gray with 10px above and below, over a hairline; **Portfolio** is an Ink link that underlines on hover. One quiet line, so the page title stays the first thing you read. It isn't sticky. A "Skip to content" link, hidden until keyboard focus, comes first.

**Tabs** (Discounts, Stores) sit under the page subtitle: 14px Pencil Gray links on a hairline rule, 24px apart. The current tab is Ink with a 2px Ink underline that sits on the rule (`aria-current="page"`). No fill, no accent: they're chrome.

The footer has the same links' quieter form: 13px Pencil Gray links that turn Ink on hover, under a hairline rule, next to the line "Deals as advertised by email. Check the store's site for current terms."

A **store name** that leads to its page (beside its bars, in table headers, above its emails) looks like the text around it and underlines on hover. Links inside the data stay ink-colored, so Ledger Blue isn't added as small text (see the contrast gaps).

### Store figures
A ledger row under the store's name and its one-line note, not a set of stat cards: a hairline rule above, then three figures in equal columns (one column under 520px). Each is a 13px Pencil Gray label, a 24px/600 tabular value (an exception to the Small Type Rule), and a 12px Pencil Gray note of a few words ("exact · up to 85%", "every week"). Other offers uses the same row with 17px values.

### One-line rows (best weeks, dollar amounts)
Rows divided by Rule Line hairlines, at least 44px tall: a 15px/600 tabular value ("up to" before it in 13px Pencil Gray), a 6px Wash track with a series-color bar (best weeks only), "Week of Feb 23" in Pencil Gray, then the subject cut to one line (or, for dollar amounts, the sentence with the amount highlighted as in week details). A best-week row is a disclosure button with a drawn chevron that turns 90° (no turn under reduced motion) and opens the email in place. Under 640px the bar hides and the text wraps to a second line.

### Method disclosure
"How these are counted": a hairline-bordered `<details>` at the bottom of the store page, closed by default, its summary in Ink and its notes in 13px Pencil Gray at a 75ch measure. Method notes live here instead of under each card, whose notes stay under about 10 words.

### Sortable table (every store)
The table style above, at full page height (the page scrolls, not the table; it scrolls sideways on a phone). Each heading is a button in the heading's own color; the sorted one turns Ink and gets a drawn 8px triangle, and its `th` carries `aria-sort`. The triangle sits on the outer side of the label (before it in right-aligned number columns), so labels line up with their values. Store names are Ink, unlike the Pencil Gray week labels of the weekly table, because here they're what you scan. Missing values are a dash and always sort last.

### Ladder ("How often it reached each level")
A static list: each level is a row with its label, an 8px bar on a Wash track, a tabular Pencil Gray count ("47 of 49", "every week", "never"), and a **typical** tag (the Tags style) on the row the typical week sits on. Levels with the same count show once, at the highest. The bar is the store's series color, the one place series color appears outside the chart besides the best-week bars, because it is data.

## Do's and Don'ts

### Do:
- **Do** keep chrome neutral and let the five series colors be the only saturated color on the dashboard. Store logos are the one exception, at 24px or less.
- **Do** give every new color a dark-mode counterpart.
- **Do** use hairline borders and Wash fills for structure and state. Add a shadow only to something that floats.
- **Do** use tabular figures for any column or list of numbers.
- **Do** keep the table view equal to the chart. It's the accessible alternative, because four of the five light-mode store colors are under 3:1 against white (orange 2.9, green 2.5, amber 2.1, pink 2.5).
- **Do** say in words when something is a guess ("Probably Apparel"), not with color or line style alone.

### Don't:
- **Don't** add new accent colors or color-code UI elements. A second hue in the chrome competes with the data.
- **Don't** recolor a store's bars when the selection changes.
- **Don't** join one month's or week's offer to the next with a line, and don't fill in a missing one. A gap is information, and the kind of gap is too.
- **Don't** set body text below 12px or headings above 24px.
- **Don't** use Ledger Blue or Alert Red for small text on light backgrounds until the contrast gaps below are fixed.

### Known contrast gaps (measured 2026-12-05, against WCAG 2.2 AA's 4.5:1 for text)
- Ledger Blue as text in light mode: 4.1:1 on Card White, 3.9:1 on Ledger Paper. It's used for links and "Show more".
- Alert Red as text: 4.4:1 on Card White, and 4.0:1 on dark Card White, because it has no dark variant.
- Pencil Gray passes in both modes (5.5–7.2:1), and Ink passes easily.
