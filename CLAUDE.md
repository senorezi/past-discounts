# Discount Tracker

Reads promotional emails from Gmail daily, detects discounts with rules, stores them in PostgreSQL (SQLite until 2026-12-28), and publishes a redacted copy to the public site https://pastdiscounts.carlcastillo.dev (`pastdiscounts.com` redirects there).

**Read [docs/discount-tracker.md](docs/discount-tracker.md) before changing anything non-trivial.** It's the manual for the whole app. Plans and results for past changes are in `docs/updates/`, one file per change. That folder is private: it's on the PC and ignored by Git. To plan a new feature, the user runs `/cc-feature`. To check what the running app did (a response, an error, a log, a stored row) without changing anything, `/cc-info`.

## Layout

- `ingest/`: Python scraper, the `tracker` command (`ingest/src/tracker/`: `domain/`, `application/`, `infrastructure/`, plus `bootstrap.py`, `cli.py`, `reports.py`)
- `web/`: Next.js 16 dashboard that reads only the public database (`core/domain/`, `core/application/`, `infrastructure/`, `app/` with the pages, components in `app/_components/`, `composition.ts`). Links go through `web/lib/routes.ts`. Read [web/AGENTS.md](web/AGENTS.md) before writing web code: this Next.js version differs from what you know.
- `deploy/`, `scripts/`: server config (Caddy, systemd) and scripts (deploy, backup, `pull-db.ps1`)
- Dividend Tracker (the Dividend Calculator until 2026-12-26) is its own repository, `dividend-tracker`, and site, https://dividends.carlcastillo.dev. Here, `/dividend-calculator` only redirects there.
- Databases: `discounts_private` (full emails) and `discounts_public` (redacted, what Past Discounts reads). Both on the server and on the PC.
- `publish.toml` (redaction terms, block/allow lists), `ingest/.env` and `web/.env.local` (Postgres addresses with a password). These and `credentials.json` / `token.json` are private and gitignored.

## Architecture

Both sides use clean architecture: imports point inward only, use cases receive their adapters (constructor injection), and tests use fakes instead of Gmail or a database. `ingest/tests/test_architecture.py` and `web/tests/architecture.test.ts` enforce this. A schema change is a new numbered file in `ingest/src/tracker/infrastructure/migrations/`. The web's repository tests run on tables built from `migrations/public/`, so it must be matched in `web/`.

## Tests

```powershell
cd ingest; ..\.venv\Scripts\python -m pytest   # needs Postgres and ingest/.env (see the manual)
cd web; npm test; npx tsc --noEmit; npm run lint   # also needs Postgres; from a path starting with capital C:
```

## Rules

- Don't start, restart or probe the `web/` dev server. The user runs it.
- Email parsing stays rules-based. No LLM classification.
- Gmail access is read-only.
- The server holds the main copy of the data; the PC's is a copy that may lag behind. Run `tracker reclassify` on the server, not at 6:00 AM Eastern (the daily run). Try it locally first with `--report` or `--db URL`.
- This repository is public. Before every push, run `.venv\Scripts\python scripts\check-public.py`, which finds private details in the files. Never push commits from before 2026-12-30: they're in the private `past-discounts-archive`. Don't link to `docs/updates/` from a file Git tracks. Never write a private detail in a file Git tracks, and never name a sender that `publish.toml` blocks or ignores.
- Nothing personal reaches the public database: new published fields go through redaction and the check in `tracker publish`.
- For UI changes, use the Impeccable skill on the specific component being changed (critique before, audit and polish after), if it's installed. Read `PRODUCT.md` / `DESIGN.md` if they exist. No live mode, and don't start a dev server for it. Details are in the `/cc-feature` skill.
- When code changes, update the matching section of `docs/discount-tracker.md` in the same change.
- Commit only when asked.
