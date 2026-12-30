# Past Discounts

A website that shows the percentage discounts stores advertised by email, by month and by week: https://pastdiscounts.carlcastillo.dev

## The app

It has two parts:

- **Scraper** (Python): reads promotional emails from Gmail once a day, finds the discounts in them, and saves them.
- **Website** (Next.js): shows the discounts for one store at a time, as a chart or a table, with the emails behind each week.

```mermaid
flowchart LR
    T["systemd timer<br/>6:00 AM Eastern"] --> I["scraper"]
    G["Gmail"] -->|read-only| I
    I -->|full emails| P[("private database")]
    P -->|redacted copy| D[("public database")]
    D -->|read-only| W["website"]
```

1. A timer starts the scraper every day at 6:00 AM Eastern.
2. The scraper fetches new emails from Gmail with read-only access.
3. Fixed rules search the subject, preview, image text and body for percentages, dollar amounts, promo codes, free shipping and buy-one-get-one offers.
4. The full emails and their discounts are saved in the private database.
5. The public database is rebuilt in one transaction. Names, email addresses and long numbers are removed. Email bodies and promo codes aren't copied.
6. The website reads the public database.

## Infrastructure

Everything runs on one Linux server, shared with three other projects.

```mermaid
flowchart LR
    V["visitors"] --> CF["Cloudflare"] --> C["Caddy"] --> W["website<br/>(systemd service)"]
    W --> DB[("Postgres")]
    S["scraper<br/>(systemd timer)"] --> DB
    B["backup<br/>(systemd timer)"] --> DB
```

| Part | What |
|---|---|
| Server | Ubuntu on a VPS |
| DNS and proxy | Cloudflare. The firewall accepts web traffic only from Cloudflare's addresses. |
| Web server | Caddy |
| Website | Next.js, React and TypeScript, as a systemd service |
| Scraper | Python, started by a systemd timer |
| Database | Postgres, with one private and one public database, reached over a local socket |
| Accounts | The scraper and the website run as separate system accounts. The website's account can only read the public database. |
| Backups | Daily. The last 7 are kept. |
| Deploy | A script on the server pulls the code, runs the tests, builds, updates the tables and restarts the website. It stops if a step fails. |
| CI | GitHub Actions runs the scraper's and the website's tests on every push, and builds the website. |

The setup of the shared server is in [carl-castillo-portfolio](https://github.com/senorezi/carl-castillo-portfolio/tree/main/server).

## Folders

| Folder | What |
|---|---|
| `ingest/` | The scraper, its database migrations and tests |
| `web/` | The website, its API and tests |
| `deploy/`, `scripts/` | The systemd units, the Caddy site file, and the setup, deploy and backup scripts |
| `docs/` | [The manual](docs/discount-tracker.md) |

[Setting up Postgres on the PC](docs/discount-tracker.md#setting-up-postgres-on-the-pc) and [Commands](docs/discount-tracker.md#commands) say how to run it and its tests.

---

Copyright © 2026 Carl Castillo. All rights reserved. The code is public to read; it isn't licensed for reuse.
