---
name: cc-feature
description: Plan and build a feature anywhere in the app: the website or the ingest scraper and its databases. Reads docs/discount-tracker.md for context, writes a plan to docs/updates/, then after approval builds it test-first, runs every check and updates every affected markdown file.
argument-hint: <describe the feature>
disable-model-invocation: true
---

# Feature for the app

The feature to plan: **$ARGUMENTS**

If that's empty, ask what the feature is and stop.

The app has two parts, and a feature can touch either:

- **The website** (`web/`): the dashboard that reads the public database (`discounts_public`). Pages and the root layout in `web/app/`, components in `web/app/_components/`, rules in `web/core/`, routes in `web/lib/routes.ts`, redirects in `web/next.config.ts`. The portfolio and the other projects are separate repositories.
- **Ingest** (`ingest/`): the `tracker` command that reads Gmail, detects discounts and writes the two Postgres databases, `discounts_private` and `discounts_public`.

Say in the plan which parts the feature touches. Skip the steps below that don't apply (a change to the page's top line doesn't need data queries or redaction).

There are two stages. **Stage 1 always ends with a written plan and a stop.** Start Stage 2 only after the user approves the plan in a later message.

## Stage 1: Plan

1. **Read `docs/discount-tracker.md` in full.** It's the manual for the whole app: how ingest works, the code layers, both databases, the dashboard, the server and the daily run. Treat it as the source of truth, and check the code wherever the plan depends on a detail.
2. **Read related earlier plans.** List `docs/updates/` and read any plan on the same area:
   - detection, scope, categories, `reclassify` → `2026-12-04-category-parsing-plan.md`
   - public site, public database, server, deploy, timers, backups → `2026-12-04-production-plan.md`
   - Postgres, migrations, the move from SQLite → `2026-12-27-postgres-plan.md`
   - routes, the address, redirects, the four sites → `2026-12-25-separate-sites-plan.md`
3. **Read the code that would change.** Use the "Code structure" table (Python) and the "How it works" table under Dashboard (web) to find it. Read the tests next to it too. For web code, read `web/AGENTS.md` first: this Next.js version differs from what you know.
4. **Check against real data when the feature depends on it.** Run read-only queries on the PC's databases with `.claude/skills/cc-info/query.py` (`private` or `public`). Say in the plan that the local copy may lag the server and give its newest `received_at`. Don't write to either database while planning.
5. **If the feature changes the UI** (anything a visitor sees in `web/app/`), run the design review in [UI changes: Impeccable](#ui-changes-impeccable) and put what it finds in the plan's Design section.
6. **Write the plan** to `docs/updates/YYYY-MM-DD-<short-kebab-name>-plan.md`, using today's date. Use the template below.
7. **Report and stop.** Link the plan file, summarize it in a few lines and list the open questions. Don't change code yet.

### Plan template

Match the style of the existing plans: plain language, short sentences, absolute dates, real numbers from queries (with the date they were measured), tables where they help. Leave out sections that don't apply.

```markdown
# Plan: <what the feature does, in plain words>

Status (YYYY-MM-DD):

| Phase | Status |
|---|---|
| 1 (<name>) | **Not started.** |

## Goal

<What changes for the user. A before/after table works well when the feature changes stored or displayed data.>

## What the investigation found

<Facts from the code and the data that shape the design. Name files and functions. Give numbers with the query date.>

## Plan

Each phase should work on its own and be testable.

### Phase 1: <name>

<What changes, in which files, and why. Note which layer each change is in (domain / application / infrastructure / entry point, or core/domain / core/application / infrastructure / app on the web side).>

**Tests:** <the test files and cases to add, change or remove, written before the code; see [Unit tests](#unit-tests)>

### Phase 2: ...

## Design

<UI changes only. What Impeccable's critique or shape pass found about the target component, which suggestions this plan takes, and which it turns down and why. Leave out for changes with no UI.>

## Rollout

<Anything beyond "merge and deploy": run `tracker reclassify` on the server (not at 6:00 AM Eastern), rebuild the public database, edit `/etc/discount-tracker/publish.toml`, a new systemd unit, a step only the user can do (Google Cloud, Hostinger, Cloudflare). Leave out if nothing.>

## Docs to update

<Which sections of docs/discount-tracker.md and which other files change. Use the checklist in the skill.>

## Decisions

<Choices made and why, including options turned down.>

## Open questions

<Things the user has to decide before or during the build.>

## Files to change

| File | Change |
|---|---|
```

## Stage 2: Build (after approval)

A phase is done when four things are true: **the code does what the plan says, unit tests cover it and pass, every check passes, and every markdown file that describes the changed behavior says what's true now.** Don't report a phase as done with any of the four missing; if one can't be met, say which and why.

1. **Build one phase at a time.** Keep the clean-architecture rules: imports point inward, use cases receive their adapters, tests use the fakes. `ingest/tests/test_architecture.py` and `web/tests/architecture.test.ts` enforce this.
2. **Write the tests first** (see [Unit tests](#unit-tests)). Run them and watch the new ones fail for the right reason, then write the code until they pass.
3. **Run every check**, both sides, not just the one you changed (the web tests read the Python schema), and report the results as they are:
   - Python: `cd ingest; ..\.venv\Scripts\python -m pytest`
   - Web (from a terminal whose path starts with capital `C:`): `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` if routes, config or server code changed. If every suite fails with "Cannot read properties of undefined (reading 'config')", the path starts with lowercase `c:`; `Set-Location C:\Users\<you>\Desktop\past-discounts\web` first.
   - A failing check means the phase isn't done: fix it, or report it as failing with its output.
4. **For a phase that changed the UI,** run Impeccable's `audit` and `polish` on the components it touched, then `impeccable detect --json --changed` (see below). Fix what's in scope, and list the rest in the phase's results.
5. **After each phase, update the plan file:** set the phase's row in the Status table, and add a `### Phase N results` section with what was built, the tests added (by file), the check results with counts, measured results (with the date) and anything that differed from the plan.
6. **Update the docs** (see [Docs checklist](#docs-checklist)) in the same change as the code, so `docs/discount-tracker.md` always describes what's actually there. `docs/updates/` is private (ignored by Git), so don't link to a plan from a file Git tracks; put what a reader needs in the manual itself.
7. **Report:** what changed from a visitor's point of view, the tests and every check's result, every markdown file updated, and rollout steps.
8. Commit only when the user asks. When they ask to deploy: commit, push `main` (the server deploys what's on GitHub), run `ssh discount-tracker /srv/discount-tracker/scripts/deploy.sh`, check https://pastdiscounts.carlcastillo.dev answers, and mark the plan's Status as deployed with the date.

## Unit tests

**What needs a test:**

- Every new or changed behavior: a rule, a calculation, a query, a parameter, an API response shape.
- Every bug fix: a test that fails without the fix.
- Edge cases the code handles on purpose: empty data, a single week, ties, "up to" on and off, the Jan 1 window, time zones, fewer than 5 weeks (`MIN_WEEKS_FOR_TYPICAL`).
- Removed behavior: delete or rewrite the tests that asserted it.

**Where tests go:**

| Code | Tests | How |
|---|---|---|
| `ingest/src/tracker/domain/` | `ingest/tests/domain/` | Pure functions, no I/O |
| `ingest/src/tracker/application/` | `ingest/tests/application/` | Pass the fakes in `fakes.py`; no Gmail, no files |
| `ingest/src/tracker/infrastructure/` | `ingest/tests/infrastructure/` | Throwaway Postgres databases. Needs `ingest/.env` |
| `web/core/domain/` | `web/tests/domain/` | Pure functions |
| `web/core/application/` | `web/tests/application/useCases.test.ts` | A fake repository and a fixed clock |
| `web/infrastructure/` | `web/tests/infrastructure/` | A small public database, built from `migrations/public/`; a Python schema change must be matched here |
| `web/app/api/` parameters and responses | `web/tests/api/` | |
| `web/lib/` | `web/tests/lib/` | Pure functions |

**React components have no test runner.** Vitest runs in Node and only picks up `web/tests/**/*.test.ts`. So keep components thin: logic a component needs (sorting, picking, formatting, wording that depends on data, building a link) goes in `core/domain/`, `core/application/` or `lib/` as a plain function, tested there. Don't add a DOM testing library or change the test setup without asking.

## UI changes: Impeccable

Use the Impeccable skill ([impeccable.style](https://impeccable.style/)) for any change a visitor sees. It works best when pointed at one component or section, not the whole site, so always name a target: `SiteHeader`, `WeekDetails`, `CompanyPicker`, `DiscountChart`, `DiscountTable`, the filters in `Dashboard`, `/about`, `/privacy`, the footer; for the Dividend Calculator, `PayoutChart`, `HoldingsTable`, `HoldingForm` and the sign-in page.

1. **Check that it's installed:** look for `.claude/skills/impeccable/` in the project or `~/.claude/skills/impeccable/`. If it isn't installed, say so in the plan's Design section and tell the user how to install it (`npx impeccable install` from the project folder, then `/impeccable init`). Then continue without it. Don't install it yourself.
2. **If `PRODUCT.md` or `DESIGN.md` exists** (written by `/impeccable init` and `/impeccable document`), read them. They hold the audience, the goals and the visual system.
3. **While planning,** invoke the `impeccable` skill on the target:
   - changing an existing component → `critique <target>`
   - a new component or page → `shape <the idea>`, which gives a design brief
   - a specific need → the matching command, e.g. `clarify` for copy, `layout` for spacing, `typeset`, `adapt` for mobile, `harden` for empty, error and overflow states
4. **While building,** after the phase's code works, run `audit <target>` (accessibility, theming, responsiveness), then `polish <target>`, then `impeccable detect --json --changed`.
   Match the effort to the change: a few removals or a copy tweak need the detector (`impeccable detect --json <file>`) and a short design check, not the full two-agent critique.
5. **Keep what already works.** The current visual system, the 5-color palette checked for color-blind readability (`web/lib/palette.ts`), light and dark mode, and the table view as the accessible alternative to the chart. Don't let a suggestion change components outside the plan's target.
6. **Don't use live mode** (`/impeccable live`), and don't start a dev server for any Impeccable command. Impeccable checks its work with screenshots (`impeccable shot <page>`). Take them only if the user already has `npm run dev` running at http://localhost:3000. Otherwise ask them to start it and say what to look at.

## Docs checklist

For each kind of change, the sections of `docs/discount-tracker.md` to check:

| Change | Sections |
|---|---|
| Discount patterns, scope or category rules | How discounts are found; What a discount applies to (kinds table, categories list, sender fallback, coverage numbers) |
| New or changed column or table in the private database | Database (schema block, design choices); a new numbered file in `ingest/src/tracker/infrastructure/migrations/private/` |
| What the public database holds or which emails are published | Public database; a new file in `migrations/public/`; a new table also goes in `scripts/web-grants.sql`; the web's repository tests are built from these files |
| Redaction or `publish.toml` keys | Public database (Redaction); `ingest/publish.example.toml` |
| New `tracker` command or option | Commands |
| New file or module | Files; Code structure (Python) or the "How it works" table under Dashboard (web) |
| New environment variable | The settings table under Code structure, or Dashboard → Run it for `web/` |
| Dashboard behavior or UI | Dashboard → What it shows; `DESIGN.md` if the visual system changed (colors, type, spacing, components) |
| Store statistics | Store statistics |
| New test files or a change to how tests run | Commands (Run the tests), Dashboard → Run it, and `CLAUDE.md` → Tests |
| New or changed API route | Dashboard → How it works |
| Server, systemd, scripts, deploy | Server; Scheduled task; `deploy/` and `scripts/`; production plan's "How you'll work after launch" if the routine changes |
| A new way for something to fail | Troubleshooting, and Maintenance if there's a fix procedure |
| Changed counts (emails, discounts, coverage) | Quote new numbers with the date; keep the older ones if they're dated history |

Also check the opening paragraph and "How it works" at the top whenever the feature changes what the app does overall.

When behavior is removed or replaced, keep one dated line saying what it was ("Until 2026-12-16 a tile also showed…"), using the date the change reaches the site, not the date it was written.

**Other files to keep true:**

| File | Update when |
|---|---|
| `CLAUDE.md` | The layout, the test commands or a project rule changes |
| `PRODUCT.md` | A sentence about what the site does or shows is no longer true |
| `DESIGN.md` | The visual system changes; then run `/impeccable document` so `.impeccable/design.json` matches |
| `ingest/publish.example.toml` | A new `publish.toml` key |
| `web/app/about/page.tsx`, `web/app/privacy/page.tsx` | They describe behavior that changed (site copy, not markdown, but they make claims about the data) |

`web/AGENTS.md` is written by Next.js; don't edit it.

**Find stale text.** Before finishing, grep every `*.md` file and `web/app/**/*.tsx` for words tied to what changed (the old label, the removed feature, the old number) and fix every sentence that's no longer true. Skip `.claude/skills/impeccable/` and the dated history in `docs/updates/`.

## Standing rules for this project

- Don't start, restart or probe the `web/` dev server. The user runs it.
- Email parsing stays rules-based. No Claude or other LLM classification.
- Gmail access is read-only. Never change, send or delete email.
- The server holds the main copy of the data. A change that rewrites stored discounts (`tracker reclassify`) runs there, not at 6:00 AM Eastern when the daily run saves. Try it locally first on a copy with `--db URL` or `--report`.
- Past Discounts reads only the public database. Anything new that reaches it must go through redaction and the independent check in `tracker publish`; say in the plan how the feature keeps personal details out.
