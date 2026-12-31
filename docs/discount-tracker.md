# Discount Tracker

A Python script that reads promotional emails from Gmail every day, finds the discounts in them (percent off, dollar amounts off, promo codes, free shipping, buy-one-get-one), and stores everything in PostgreSQL. Until 2026-12-28 it was SQLite. The code for SQLite was removed the same day. To set it up on the PC, see [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc).

Built on 2026-12-03. The database is backfilled to 2026-01-01, and a scheduled task keeps it current.

## How it works

1. A timer on the server runs `tracker daily` every day at **6:00 AM Eastern** (see [Scheduled task](#scheduled-task)). Until 2026-12-04 a Windows scheduled task on the PC did this.
2. The script searches Gmail for emails received since the newest email already in the database. It goes back one extra hour to catch emails that were delivered late.
3. Each email it hasn't seen before is downloaded, scanned for discounts, and saved to the private database, `discounts_private`. Emails from senders on the `ignore` list in `publish.toml` are dropped instead (see [Removing a sender](#removing-a-sender)).
4. Then it rebuilds the public database, `discounts_public`: the redacted copy the website reads. The output goes to the server's journal (on the PC: `logs/discounts.log`).

Gmail access is **read-only**. The script never changes, sends or deletes email.

### Which emails count

An email is included if it is in Gmail's **Promotions** tab, or if its subject contains any of: discount, sale, "% off", coupon, "promo code", deal, offer, savings, clearance.

### How discounts are found

First the text is cleaned: HTML character codes such as `&zwnj;` are decoded and the invisible characters emails pad their preview text with are removed. Then regular expressions search four places, in this order: the **subject**, Gmail's **preview text**, image **alt text** (see `html_extras` under [Database](#database)), and the **body**. A discount found in several places is stored once, with the first place it was found as its `source`. The body comes last because most of it is the store's menu and footer.

| Kind | Example matches |
|---|---|
| `percent_off` | "30% off", "30%off", "Up to 60% Off", "Extra 20% off", "Save up to 30%", "40-70% off" |
| `amount_off` | "$25 off", "Up to $50* OFF", "Save $100" |
| `code` | "code VIP30", "Promo code: HOLIDAY25" |
| `free_shipping` | "Free shipping" |
| `bogo` | "BOGO", "Buy one, get one free" |

A range ("40-70% off") is stored as its top value with `is_up_to = 1`, like "up to 70% off".

Pattern matching misses some deals. For example, "Fly from $38" isn't matched because it isn't phrased as an amount off. To improve detection, change the patterns in `detection.py` or `classification.py` (in `ingest/src/tracker/domain/`), then run `tracker reclassify` (see [Commands](#commands)) to apply them to every stored email without fetching anything from Gmail.

### What a discount applies to

For percent-off and dollar-off discounts, `classification.py` reads the words around the discount. These are rules, not a language model.

- **The words after it:** "40% off **tailored styles**", "30% off tees, shorts & more". Reading stops at punctuation or at words like "plus", "ends", "with" or "today". Filler such as "almost all", "your" or "select" is dropped from the stored phrase. Web addresses are ignored, because plain-text emails put one between the offer and its product.
- **The words before it,** only when they name a category: "**gifts** up to 60% off", "**Patio Furniture** - Up to 60% off".

`clean_items` turns the phrase into a short name: it ends where a sentence begins ("shirts ~~you'll wear on repeat~~"), and it's empty when it names nothing ("order applied", "sale styles", "sitewide"), which leaves it to the scope.

The result goes in three places:

| Field | Values | Example |
|---|---|---|
| `scope` | `sitewide` ("sitewide", "everything", "your purchase", "one item"), `sale` ("sale", "clearance", "markdowns"), `select` ("select", "exclusions apply"), `category` (names a category), or `NULL` (unknown) | "40% off your purchase" → `sitewide` |
| `items` | What the offer names, or `NULL` | "tailored styles" |
| categories | Zero or more keys in the `discount_categories` table | "tees, shorts & more" → `apparel` |

The categories are `apparel`, `shoes`, `accessories`, `beauty`, `home`, `kids`, `gifts` (includes flowers), `travel`, `food`, `entertainment`, `pets`, `electronics`, `health`, `auto`, `services` and `new` (new arrivals). The words for each are in `classification.CATEGORIES`. Apparel isn't split into men's and women's.

**Fallback from the sender.** When an offer names nothing ("Up to 60% off | Black Friday") and isn't sitewide or a sale, it gets the sender's usual category from `classification.SENDER_CATEGORIES`, a hand-made list of about 100 stores that mostly sell one kind of thing (Brooks Brothers is apparel, West Elm is home). These rows are stored with `method = 'sender'`, so they can be told apart from categories the email actually names. Department stores and deal sites aren't in the list on purpose, and neither is any sender that `publish.toml` blocks or ignores (keep private senders out of the code). To add a store, add its domain to that list and run `tracker reclassify`.

**Conditions.** `conditions.py` records what a shopper has to do to get a discount, in the `discount_conditions` table (since 2026-12-27):

| Key | Example |
|---|---|
| `code` | "30% off with code VIP30" |
| `store_card` | "30% off when approved for the World Market Credit Card" |
| `sign_up` | "Sign up for texts, get 25% off" |
| `first_order` | "15% off your first purchase" |
| `members` | "Members save 25%" |
| `app` | "extra 15% off in the app" |
| `bogo` | "Buy one, get one 50% off" |
| `multi_buy` | "30% off when you buy 3+" |
| `min_spend` | "30% off when you spend $200+" |

The wording must be right next to the discount, with no other offer or sentence end between them, so some are missed rather than guessed. When an email repeats a discount, the first mention decides, except that a code counts from any mention, and a store card or sign-up only when every mention has it: many emails end with "Sign up for texts, get 25% off". A condition doesn't change which offers count in the graph. To add one, add its rule there and its label in `web/lib/offer.ts`.

Coverage on 2026-12-27 on the PC's copy (emails to 2026-12-07), for the 8,045 emails with a percent-off discount. Fewer have a phrase than before (75% on 2026-12-04) because a phrase that only says "sitewide" or "sale" is no longer kept:

| At least one percent-off discount has… | Emails |
|---|---|
| a phrase (`items`) | 56% |
| a scope | 72% |
| a category named in the email | 37% |
| a category, including the sender fallback | 73% |
| a scope or a category | 94% |

## Files

| File | Purpose |
|---|---|
| `README.md` | The front page on GitHub: the app, its infrastructure and the folders |
| `ingest/` | The scraper: the `tracker` Python package and its tests (see [Code structure](#code-structure)) |
| `requirements.txt` | Installs `ingest/` and its packages into `.venv` |
| `.venv/` | Python virtual environment with those packages installed |
| `credentials.json` | OAuth client from Google Cloud. **Keep private.** |
| `token.json` | Saved Gmail login. Created on first sign-in. **Keep private.** |
| `publish.toml` | Names to redact, senders to hide on the public website, and senders never to store. **Keep private.** Template: `ingest/publish.example.toml` |
| `ingest/.env` | The PC's Postgres addresses, with a password (see [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc)). Template: `ingest/.env.example`. Gitignored. **Keep private.** |
| `web/.env.local` | The website's settings on the PC: `PUBLIC_DATABASE_URL`, the public database's address, with a password. Gitignored. **Keep private.** |
| `logs/discounts.log` | Output from the PC's scheduled runs, until 2026-12-04 |
| `.gitignore` | Keeps credentials, token, databases, `publish.toml`, logs and venv out of git |
| `web/` | Next.js dashboard that charts discounts from the database (see [Dashboard](#dashboard)) |
| `Dockerfile` and `.dockerignore` in `web/` and `ingest/` | How the website and the scraper become images, and what's kept out of them (see [The container images](#the-container-images)) |
| `.github/workflows/` | What GitHub Actions runs: `ci.yml` (tests and checks) and `cd.yml` (the container images) |
| `scripts/check-public.py` | Looks for private details before a push (see [Commands](#commands)) |

## Commands

Run these from the project folder (`past-discounts`). The `tracker` command is installed in `.venv`; it reads `ingest/.env`, `credentials.json` and `token.json` in the folder it's run from.

```powershell
# Fetch new emails and print them to the console
.venv\Scripts\tracker ingest --sign-in

# Write output to a log file instead
.venv\Scripts\tracker ingest --log logs\discounts.log

# Backfill every email since a date (resumable; skips emails already stored)
.venv\Scripts\tracker backfill --since 2026-01-01 --sign-in

# Sign in to Gmail again
.venv\Scripts\tracker auth

# Record which stored emails are in Gmail's Promotions tab (about a minute)
.venv\Scripts\tracker promotions

# Re-run detection on every stored email after changing the rules (no Gmail access; about 2 minutes)
.venv\Scripts\tracker reclassify

# Show what reclassify would find, without changing anything
.venv\Scripts\tracker reclassify --report

# Delete the stored emails of senders on the ignore list in publish.toml (no Gmail access)
.venv\Scripts\tracker forget

# Show what forget would delete, without changing anything
.venv\Scripts\tracker forget --report

# Rebuild the public database (no Gmail access; about 15 seconds). Run after reclassify or forget.
.venv\Scripts\tracker publish

# The same, plus a review: every public company, redacted text, what was left out and why
.venv\Scripts\tracker publish --report

# Fetch new emails, then rebuild the public database (the server's daily run)
.venv\Scripts\tracker daily --sign-in

# Create or update the tables of both databases
.venv\Scripts\tracker migrate

# Before every push: look for private details in the files GitHub would get
.venv\Scripts\python scripts\check-public.py

# Run the tests (they need Postgres; see "Setting up Postgres on the PC")

cd ingest; ..\.venv\Scripts\python -m pytest
```

`check-public.py` searches for what `publish.toml` keeps private, personal email addresses, public IP addresses, user folders and the Google Cloud project ID. It prints the file, the line and the kind of detail, never the detail. It only finds what it knows to look for, so read a new document before pushing it. Added 2026-12-30.

`ingest`, `backfill` and `daily` never open a browser unless given `--sign-in`. Without it, if the Gmail login has expired, they write an error and stop.

To set up `.venv` from scratch: `python -m venv .venv`, then `.venv\Scripts\pip install -r requirements.txt`.

### Setting up Postgres on the PC

The scraper's and the website's tests need PostgreSQL 17 or later. Without it they fail with these steps instead of skipping, because the queries are what they check. Once:

1. Create the role and the two databases (it asks for the `postgres` password):

   ```powershell
   & "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -c "CREATE ROLE tracker LOGIN CREATEDB PASSWORD 'choose-one';" -c "CREATE DATABASE discounts_private OWNER tracker;" -c "CREATE DATABASE discounts_public OWNER tracker;"
   ```

2. Copy `ingest/.env.example` to `ingest/.env` and put the password in its three addresses. `TRACKER_TEST_DATABASE_URL` is for the tests; the other two are the databases `tracker` uses.

Each test run creates its own databases, named `tracker_test_…`, and drops them at the end. The website's tests read the same `ingest/.env`.

GitHub Actions also runs both sides' tests on every push, and the website's type check, lint and build. Each side gets its own temporary machine with an empty Postgres 18. A third job checks the server's shell scripts with ShellCheck: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It only tests; it doesn't deploy. A second workflow builds the container images: see [The container images](#the-container-images).

To use the server's data on the PC, once:

1. Run `.\scripts\pull-db.ps1`. It fills both databases from the server.
2. Set `PUBLIC_DATABASE_URL` in `web/.env.local` to the public database's address, and restart the dev server.

`tracker reclassify` replaces every email's stored discounts. The main copy is on the server now, so run it there, not at 6:00 AM Eastern, when the daily run is saving. Its report shows the share of emails with a scope and a category, counts per category, and 30 random emails with what was found, so mistakes are easy to spot. `--db URL` runs it on another copy of the database, given its Postgres address.

`tracker forget` is the only command that deletes data. Like `reclassify`, run it on the server, not at 6:00 AM Eastern, with `--report` first; `--db URL` runs it on a copy. It needs `publish.toml`. See [Removing a sender](#removing-a-sender).

## Code structure

`ingest/src/tracker/` follows clean architecture: imports point inward only, and `tests/test_architecture.py` fails if they don't.

| Layer | Folder | Holds | May import |
|---|---|---|---|
| Domain | `domain/` | `models.py` (Email, Discount, CategoryTag), `detection.py` (discount patterns), `classification.py` (scope, categories, sender list), `conditions.py` (codes, store cards and other conditions), `text.py` (cleanup, alt text), and for the public site: `publishing.py` (what may be published), `redaction.py` (removing personal details), `context.py` (excerpts), `company.py` (one company per domain, and its display name) | Python only |
| Application | `application/` | `ports.py` (the interfaces `MailSource`, `EmailRepository`, `PublicStore`, `Clock`) and one use case per file: `ingest.py`, `backfill.py`, `reclassify.py`, `promotions.py`, `publish.py`, `forget.py` (deleting ignored senders) | domain |
| Infrastructure | `infrastructure/` | `gmail_source.py` and `gmail_auth.py` (Gmail), `postgres_private.py` and `postgres_public.py` (the two databases), `postgres.py` (connecting), `migrate.py` with `migrations/private/` and `migrations/public/` (their tables), `publish_config.py` (reads `publish.toml`), `config.py` (settings from environment variables), `clock.py` | application, domain, Google libraries, `psycopg` |
| Entry points | `bootstrap.py`, `cli.py`, `reports.py` | `bootstrap.Container` builds the adapters and passes them into the use cases (dependency injection by constructor). `cli.py` is the `tracker` command; `reports.py` prints results. | everything |

Use cases never create their own Gmail client or database connection: they receive them. The tests in `tests/application/` pass in-memory fakes (`fakes.py`) instead, so they run without Gmail or a database. The tests in `tests/infrastructure/` use throwaway Postgres databases.

Settings come from environment variables. `TRACKER_HOME\ingest\.env` is read too, if it exists; the environment wins over it. Only the two database addresses have no default: a command that opens a database stops if its address isn't set.

| Variable | Default |
|---|---|
| `TRACKER_HOME` | the current folder, so run `tracker` from the project folder |
| `TRACKER_PRIVATE_DATABASE_URL` | none. The private database's Postgres address, such as `postgresql:///discounts_private` |
| `TRACKER_PUBLIC_DATABASE_URL` | none. The same for the public database |
| `TRACKER_TEST_DATABASE_URL` | none. For the tests only: any database the role can connect to |
| `TRACKER_PUBLISH_CONFIG` | `TRACKER_HOME\publish.toml` |
| `GMAIL_CREDENTIALS_FILE` | `TRACKER_HOME\credentials.json` |
| `GMAIL_TOKEN_FILE` | `TRACKER_HOME\token.json` |
| `SITE_TIMEZONE` | `America/New_York` (weeks on the website are grouped in this time zone) |

## Public database

The website reads the public database, `discounts_public`, and can't connect to the private one, `discounts_private`. `tracker publish` rebuilds the public one from the private one in one transaction, so a reader sees the old version or the new one, never a mix.

**What's in it:** companies (domain, display name; see [Store names](#store-names)), and for each published email its company, time received, date and week in Eastern time, and redacted subject; for each deal its kind, value, "up to", scope, items, categories, conditions and the sentence around it (redacted). **What's not:** email bodies, preview text, Gmail ids, sender addresses, `html_extras` and promo codes (many are personal, single-use codes).

**Which emails are published:**

| Rule | Left out on 2026-12-04 |
|---|---|
| The sender is on the `ignore` list in `publish.toml`: not stored at all (see [Removing a sender](#removing-a-sender)) | none stored (list added 2026-12-06) |
| The sender is on the blocklist in `publish.toml` (they say something personal just by existing) | 273 emails |
| The email has only promo codes | 237 |
| The email isn't in Gmail's Promotions tab, and its sender isn't on the allowlist (Southwest, American Airlines and ResortPass are) | 47 |
| The sender is a personal address (gmail.com, outlook.com and so on) | 0 |
| The company has fewer than 3 published emails | 63 |

### Store names

A store's name is the sender name it uses most often, after `company.display_name` cleans each one (rules, not a model):

- **A person writing for the store** is dropped: "Emily from Fever" → Fever, "Natalie @ SeatGeek" → SeatGeek, "Alexandre - CEO of ZEALANDE" → ZEALANDE.
- **A sale or event before or after the store** is dropped: "Black Friday at Sur La Table" → Sur La Table, "West Elm Sale" → West Elm, "Gap Cyber Monday" → Gap. The words: Sale, Black Friday, Cyber Monday, Cyber Week, Cyber Sale, New Arrivals, Savings Event, Daily Deals, with "Early" or "Pre" in front.
- **"Team …" and legal suffixes** are dropped: "Team Delugs" → Delugs, "QVO Tactical, LLC" → QVO Tactical.
- **Capitals stay** (PINK, END. and GOAT are the brands' own), and a name the rules would empty ("Early Black Friday") is kept as it was.

Cleaning comes before counting, so a store's variants add up: Sephora's "Sephora Sale", "Sephora Savings Event" and "Sephora Cyber Week" outnumber "Sephora Insider". On 2026-12-06 this changed 12 of 147 published names. The private database keeps sender names as they arrived; only `tracker publish` uses the cleaned ones, and redaction still runs on the result. Senders that are email platforms (`ccsend.com`, `wbxmail.net`, `shopifyemail.com`) still merge several businesses under one name.

**Redaction** of subjects, items, excerpts and company names (`domain/redaction.py`):

- The names and details listed under `redact` in `publish.toml` are removed, with a greeting or title before them and a possessive after them: "Jane Doe, enjoy 20% off" becomes "Enjoy 20% off", and "Dear Ms. Doe, the sale…" becomes "The sale…". Phrases under `keep` are never touched, for names that are also brands.
- Email addresses are removed.
- Card numbers, masked numbers ("XXXX-1234", "ending in 1234") and runs of 6 or more digits (member numbers, phone numbers) become "•••". Prices, dates and product codes like "L49743227" are kept.
- An excerpt that reads like a form or receipt ("intended for: Name: … Address: …", "Payment Method … Card Number") is left out; the deal still shows.

After redacting, an independent check searches everything published for the `redact` terms, email addresses and long numbers. `tracker publish` prints a `CHECK:` line if it finds any; `--report` lists them. On 2026-12-04 it found none, and a direct search of the public database for names, contact details, member numbers and card digits found none either.

**To hide a sender** add its domain to `block` in `publish.toml` and run `tracker publish`; its emails stay in the private database. **To stop storing a sender** at all, see [Removing a sender](#removing-a-sender). **To show a store** whose emails land outside Promotions, check a few of its subjects, then add its domain to `allow`.

## Database

Four tables. **`emails`** has one row per Gmail message. **`discounts`** has one row per deal found in an email. One email can have several deals. **`discount_categories`** lists the categories of each deal; one deal can have several. **`discount_conditions`** does the same for its conditions.

```sql
CREATE TABLE emails (
    id            bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    gmail_id      text NOT NULL UNIQUE,   -- Gmail message ID; prevents duplicates
    sender_name   text,
    sender_email  text NOT NULL,
    subject       text,
    snippet       text,                   -- Gmail's ~200-character preview
    body_text     text,                   -- plain-text body, kept so detection can be re-run later
    html_extras   text,                   -- JSON: image alt text and ld+json blocks from the HTML part (since 2026-12-04)
    received_at   timestamptz NOT NULL,
    fetched_at    timestamptz NOT NULL,   -- when the script saved it (filled in by default)
    is_promotion  boolean                 -- in Gmail's Promotions tab; NULL unknown (since 2026-12-04)
);

CREATE TABLE discounts (
    id        bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    email_id  bigint NOT NULL REFERENCES emails (id) ON DELETE CASCADE,
    kind      text NOT NULL,              -- percent_off | amount_off | free_shipping | bogo | code
    value     double precision,           -- 30 for "30% off", 25 for "$25 off"; NULL otherwise
    is_up_to  boolean NOT NULL DEFAULT false, -- "up to X": a best case, not a flat discount
    code      text,                       -- the promo code when kind = 'code'
    raw_text  text NOT NULL,              -- exact matched text, e.g. "Extra 30% Off"
    source    text,                       -- where it was found: subject | snippet | alt | body
    scope     text,                       -- sitewide | sale | select | category | NULL (unknown)
    items     text,                       -- what the offer names, e.g. "tailored styles"
    CONSTRAINT discounts_offer UNIQUE NULLS NOT DISTINCT (email_id, raw_text, items)
);

CREATE TABLE discount_categories (
    discount_id bigint NOT NULL REFERENCES discounts (id) ON DELETE CASCADE,
    category    text NOT NULL,            -- apparel | home | travel | ... (see "What a discount applies to")
    method      text NOT NULL,            -- phrase: named in the email | sender: the store's usual category
    PRIMARY KEY (discount_id, category)
);

CREATE TABLE discount_conditions (        -- since 2026-12-27
    discount_id bigint NOT NULL REFERENCES discounts (id) ON DELETE CASCADE,
    condition   text NOT NULL,            -- code | store_card | ... (see "What a discount applies to")
    PRIMARY KEY (discount_id, condition)
);
```

The exact tables, with their indexes, are in `ingest/src/tracker/infrastructure/migrations/private/`. The design choices:

- **`gmail_id` is unique**, so running the script repeatedly never creates duplicate rows.
- **`kind` and `value` are separate columns**, so deals can be sorted and filtered by size.
- **An email can have the same amount twice,** when each is on something else: "80% off artificial trees" and "80% off Holiday Lane ornaments" (percentages only, since 2026-12-27). Names that share a word are the same offer, and nothing is added to a sitewide one. The unique rule is on the email, the words and the item.
- **`is_up_to`** separates "up to 60% off" from a flat 60% off, so best-case offers don't rank above guaranteed ones.
- **Every matching email is stored**, including those with no deal detected, so improved detection can be applied to them later.
- **`html_extras` keeps what plain text loses.** Many emails put the offer in an image, and only the image's alt text says it in words ("40% off tailored styles"). Some also include schema.org offer data (`<script type="application/ld+json">`) with promo codes and end dates. Both are saved as JSON, for example `{"alt": ["40% off tailored styles"], "ld_json": [...]}`, and read with `html_extras::json -> 'alt'`. It's `NULL` for emails fetched before 2026-12-04 and for emails without HTML. Detection searches the alt text after the subject and preview text.
- **`is_promotion` separates promotions from personal email.** Emails are fetched if they're in Promotions *or* their subject has a word like "offer" or "savings", which also catches email that isn't marketing. New emails get the flag from their Gmail labels. `tracker promotions` filled it in for older emails on 2026-12-04: 23,267 in Promotions, 439 not. The public website will leave the 439 out.
- **Stored text is cleaned.** `snippet` and `body_text` have HTML character codes decoded and invisible padding removed. `reclassify` cleaned the emails stored before 2026-12-04 the same way.
- **Discount ids change when `tracker reclassify` runs**, because it deletes an email's discounts and inserts them again. Don't keep references to `discounts.id` outside the database.
- **Table changes are numbered SQL files** in `migrations/private/` and `migrations/public/`. `tracker migrate` applies each once, and `deploy.sh` runs it.
- **NUL characters,** which Postgres refuses, are removed when an email is saved.
- **Times are exact moments** (`timestamptz`). Use `received_at AT TIME ZONE 'America/New_York'` to show them in Eastern time.
- **Group stores by `sender_email`** (or its domain), not `sender_name`, because display names vary.

### Contents after the backfill (as of 2026-12-03)

- 23,669 emails from 2026-01-01 onward, about 1,700 to 2,600 a month
- 11,884 emails with at least one deal
- 29,776 discounts: 19,380 percent-off, 3,948 codes, 3,125 free shipping, 2,911 dollar amounts off, 412 BOGO

After the reprocessing on 2026-12-04 (23,706 emails): 30,855 discounts: 20,350 percent-off, 3,966 codes, 3,148 free shipping, 2,980 dollar amounts off, 411 BOGO. Percent-off grew mainly from ranges ("40-70% off") and "30%off" without a space.

On 2026-12-06, 15 senders that aren't stores (deal sites, apps, newsletters, local businesses) were put on the `ignore` list and deleted with `tracker forget`: 2,457 emails and 7,242 discounts. On the server (2026-12-07) that was 2,465 emails, leaving 21,388 emails, 10,287 with deals, and 23,846 discounts, and the website went from 147 stores to 132.

### Example queries

On the server, in a session that can't change anything (from PowerShell; `\q` leaves):

```powershell
ssh -t discount-tracker "cd / && sudo -u tracker env PGOPTIONS='-c default_transaction_read_only=on' psql -h /run/postgresql discounts_private"
```

On the PC, any Postgres tool works, for example pgAdmin.

```sql
-- Today's biggest flat percentage discounts
SELECT e.sender_name, d.value, d.raw_text
FROM discounts d JOIN emails e ON e.id = d.email_id
WHERE d.kind = 'percent_off' AND NOT d.is_up_to
  AND e.received_at >= date_trunc('day', now(), 'America/New_York')
ORDER BY d.value DESC;

-- Every promo code a store has sent
SELECT e.received_at AT TIME ZONE 'America/New_York' AS received, d.code
FROM discounts d JOIN emails e ON e.id = d.email_id
WHERE d.kind = 'code' AND e.sender_email ILIKE '%sephora%'
ORDER BY e.received_at DESC;

-- Stores with the deepest average flat discount (at least 20 deals)
SELECT min(e.sender_name) AS store, round(avg(d.value)::numeric, 1) AS avg_pct, count(*) AS deals
FROM discounts d JOIN emails e ON e.id = d.email_id
WHERE d.kind = 'percent_off' AND NOT d.is_up_to
GROUP BY e.sender_email HAVING count(*) >= 20
ORDER BY avg_pct DESC LIMIT 20;

-- This month's best home discounts named in the email (not guessed from the sender)
SELECT e.sender_name, d.value, d.is_up_to, d.items, e.subject
FROM discount_categories dc
JOIN discounts d ON d.id = dc.discount_id
JOIN emails e ON e.id = d.email_id
WHERE dc.category = 'home' AND dc.method = 'phrase' AND d.kind = 'percent_off'
  AND e.received_at >= date_trunc('month', now(), 'America/New_York')
ORDER BY d.value DESC LIMIT 20;

-- How often each store runs sitewide sales
SELECT min(e.sender_name) AS store, count(*) AS sitewide_deals
FROM discounts d JOIN emails e ON e.id = d.email_id
WHERE d.scope = 'sitewide'
GROUP BY e.sender_email ORDER BY sitewide_deals DESC LIMIT 20;
```

## Dashboard

A web app in `web/` (Next.js 16, React 19) with two tabs: **Discounts** (`/`) shows **when each store advertised its biggest percentage discounts**, by month and by week, one store at a time; **Stores** (`/stores/gap.com`) sums up one store's year. It's built to be public: its pages read only the public database (see [Public database](#public-database)), never the private one.

**Addresses.** The site is https://pastdiscounts.carlcastillo.dev, one of four separate sites. `pastdiscounts.com`, its first address, redirects there (Caddy), and `/past-discounts/...`, where the pages were from 2026-12-16 inside a portfolio site, redirects to the root (`web/next.config.ts`). Both keep the path and the query string, so old shared links work. Both are temporary until the new address has settled, then permanent.

### Run it

```powershell
cd web
npm run dev
```

Then open http://localhost:3000. It reads the database in `PUBLIC_DATABASE_URL` (in `web/.env.local`; see [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc)), read-only. Without that setting the pages load but show an error instead of data, and the log names the setting. Run `tracker publish` (or `daily`) to refresh the data; the site shows it on the next request.

Other commands, from `web/`:

```powershell
npm test            # unit, repository and architecture tests (vitest); needs Postgres, see above
npx tsc --noEmit    # type check
npm run lint
npm run build       # production build; doesn't touch the dev server
```

On Windows, run `npm test` from a terminal whose path starts with a capital `C:`. If the folder was opened as `c:\...` (VS Code sometimes does this), vitest loads itself twice and every suite fails with "Cannot read properties of undefined (reading 'config')". Run `cd C:\Users\<you>\Desktop\past-discounts\web` first.

### What it shows

- **Around every page:** a slim line at the top, "A project by Carl Castillo · Portfolio ↗", which links to https://carlcastillo.dev (the same line Dividend Tracker has), and the footer. A **Skip to content** link comes first for keyboard users. Pages use the whole width of the window (since 2026-12-28; before, a column of 1120px at most on the left); About and Privacy keep a 680px reading width.
- **Tabs:** **Discounts** and **Stores** under the title, on every dashboard page. They're links, so each tab and each store has its own address, and the back button works. (**Discounts** was called Compare until 2026-12-28, when it could still compare stores.)

**Discounts** (`/`):

- **Biggest offers this week:** above the store search, the 6 biggest percentage discounts emailed in the last 7 days (today included), one per store. Each tile shows the store's name (a link to its page, with its color when it's the one shown), the offer and a small 0–100% bar. **Click the offer** (the number or its bar) to show that store below, with the offer's week of emails open; only the name opens the store's page. The heading shows the 7-day window; tiles mark "up to" offers themselves. (Until 2026-12-16 a tile also showed the store's usual ("usually 30%"), the day the offer arrived and a **Compare** button; the API still returns the typical week. The offer became the chart toggle on 2026-12-16.) Stores with fewer than 5 weeks with a discount this year are left out, so every offer is from a store with a known usual. Order: highest first; on a tie, exact before "up to", then the offer that's rarer for its store, then the newest. The window doesn't reach back before Jan 1, so the strip is thin in early January. On 2026-12-04, with "up to" offers: a deal site up to 89% (usually 89%), Sur La Table up to 80% (usually 65%), FragranceNet.com up to 80%, Macy's up to 75%, Madewell 70% (usually 40%), Pottery Barn up to 70%. The tiles fade in when they load, the biggest first (since 2026-12-28).
- **Store search:** by name or domain, **one store at a time** (since 2026-12-28; before, up to 5 could be compared). Picking another replaces it. The page opens with the store that has the week's biggest offer (the first tile), unless the address names one. If there are no offers to pick from, it says "Pick a store to see when it discounts most".
- **The address keeps the selection:** `/?stores=gap.com`, so a reload or a shared link shows the same chart. Older links that name several stores open on the first one we know. A link with none we know opens on the week's biggest offer. (Until 2026-12-06 the 3 stores with the most emails were picked on every visit: Macy's, a deal site and Bed Bath & Beyond.)
- **Discount history:** the store's bars, on a 0–100% scale, under the heading "Highest discount % per month" ("Discount history" until 2026-12-28). See [Discount history](#discount-history), which the store page uses too.
- **"Up to" offers always count,** on every page. A Category dropdown here and an "Include up to offers" checkbox here and on the Stores tab were removed on 2026-12-28. Old links with `upTo=0` still open, with those offers counted. The API ignores both filters since then.
- **Store names link to the Stores tab** (by its bars, in the table header and above its emails), keeping the month or year being viewed.

**Stores** (`/stores/<domain>`, e.g. `/stores/brooksbrothers.com`):

- **Without a store** (`/stores`): a search box and **Every store**, a table of all stores with a percentage discount this year or last: emails, weeks with a discount, typical week, best exact, best "up to", latest. Click a column heading to sort by it (again to reverse); stores without a value (too few weeks for a typical week, say) stay at the bottom either way. Most emails first when the page opens.
- **Store search:** the same picker as the Discounts tab. Picking another opens its page.
- **Header:** the store's name, one line ("Based on 49 weeks of emails since Jan 1.", plus "None since Sep 25, 10 weeks ago" or "too few to say what's typical" when that applies), and three figures at 24px: **Typical week**, **Best** (the best exact discount, with a higher "up to" offer as its note: "75% · exact · up to 85%"), and **Weeks with a discount** ("49 of 49 · every week", or the longest gap and the latest). See [Store statistics](#store-statistics). With fewer than 5 weeks with a discount, Typical week says "too few weeks to tell".
- **[Discount history](#discount-history):** the store's own, with the answer as its heading ("November had the biggest discount, up to 85% off"). Picking another store keeps the year.
- **How often it reached each level:** one static row per level ("70% or more", a bar, "47 of 49", "every week" or "never"). Levels with the same count show once, at the highest of them (Macy's 10% to 50% are one row, "50% or more: every week"), and the rows stop at the first level no week reached. The row the typical week sits on has a **typical** tag. Hidden under the 5-week minimum.
- **Best weeks:** the 5 weeks with the highest discount, one row each: the value, a bar, "Week of Feb 23" (with the year when it isn't this year) and the subject on one line. A row opens in place to show its email, with **See this week in the history**, which opens that week above.
- **Other offers:** three figures (emails with a dollar amount off and the typical amount, free shipping, buy one get one), then the 3 biggest dollar amounts off, one row each: the amount, its week and the sentence it came from, because "$80 off" often means "$80 off a $400 order". A dollar amount with neither a sentence nor a mention in the subject isn't listed: Macy's "$3,000 off" was, under the subject "Today only: $117 for the Sam Edelman Sylvia crossbody" (147 of 2,799 dollar-off deals had no sentence on 2026-12-04).
- **How these are counted:** a closed section at the bottom with the method notes (weeks, split weeks, "up to" vs exact, typical, ties, dollar amounts, what an offer applies to, one year of data).
- Until 2026-12-06 the page also had a summary paragraph, a clickable "Is X% off good here?" ladder with an answer sentence, a quietest-week figure and a month-by-month table; they were replaced to cut its text (about 143 words before the chart on Macy's page).
- **Light and dark mode:** follows the system setting.
- **About and Privacy pages** (`/about`, `/privacy`), and a footer on every page: "Deals as advertised by email. Check the store's site for current terms."

### Discount history

The bars on the Discounts tab and on a store's page (`DiscountHistory.tsx`), since 2026-12-27. They answer "when is the best time to buy here?" and replaced a 52-week line chart.

1. **A year by month.** 12 bars, each the highest percentage advertised that month. The best month keeps the store's color and the others are gray; tied months are all highlighted. An exact discount beats an equal "up to" one. The month whose weeks are shown below is shaded. ‹ 2026 › changes the year, and the line under the heading says "Select a month to see its weeks". It opens on the newest year its stores have an offer in.
2. **That month by week,** always under the year (since 2026-12-27; before, it replaced the year). It opens on the newest month in which its stores have a discount, or the month of the offer a store was picked by; click another month, or use the ‹ › beside its name. The line under its name says "Select a week to see its emails", or "No percentage discounts in March 2026", as for half of all store-months on 2026-12-28. Weeks start on Monday and are **cut at the month's edges** ("Mar 1", "Mar 2–8", … "Mar 30–31"), so a month's best is always one of its bars. On 2026-12-27, 68 store-weeks spanned two months with a different best in each.
3. **A week's emails.** When a store is picked, on the Discounts tab or its own page, they open by themselves (since 2026-12-27): the week of the offer it was picked by, or else the month's newest week with a discount from that store. **Choosing a month or year opens its newest week with a discount** (since 2026-12-28; before, it closed the emails). Click a week to open it; click it again to close, which lasts until another month, year or store is chosen. Each email shows its best offer and what it's on ("50–75% off Designer suits", "80% off Artificial trees exact"), subject, the day it arrived (Eastern time), and its other offers as pills ("40–60% Shoes", "25% Sign-up offer"), 4 at first. **Email text** opens the sentences they came from. When the email doesn't say what the best offer is on, its sentence is shown instead. The first 3 emails are shown, the rest behind "Show more emails". In a window 1200px or wider, the emails are beside the two charts instead of under them, and that side repeats the line above the weeks when none is open.

- **Four kinds of column, never mixed up:** a percentage (a real 0% would be one); a **tick**, "No % off": the store emailed offers that month, but none with a percentage; **hatching**, "No offers on record": no email with an offer from then, which doesn't mean there was no sale; and a column that hasn't started, dimmed and not clickable. The key under the bars lists only what's on screen.
- **"Up to" bars** are a line at the advertised maximum over a lighter body; exact ones are solid.
- **New bars rise from the baseline** with their numbers on top, in half a second (since 2026-12-28): when the page loads, when another store or year is picked, and for the weeks when another month is. Picking a week moves nothing. If the visitor's system asks for less motion, the bars appear in place. It's CSS only (`rise` in `history.module.css`): a bar the page hasn't drawn yet is a new element, which starts its animation.
- **What an offer applies to** is read from the database (see [What a discount applies to](#what-a-discount-applies-to)): its name ("Artificial trees"), or else "Sitewide", "Sale items", "Select items" or its categories. **"Probably Apparel"**, in gray, was guessed from what the store usually sells, because the offer names nothing. Conditions follow: "With code", "Store card". The wording is in `web/lib/offer.ts`.
- **Show as table** has the same values in words, for both charts.
- **The address keeps the place:** `?year=2025`, `?month=2026-03`, `?month=2026-03&week=2026-03-09` (`web/lib/historyView.ts`), after the page's own parameters. The newest year and the month it opens on are left out, and so is a week that opened by itself. Changing any of them replaces the history entry, so the Back button leaves the page instead of stepping through months.
- **Every column is a button** with its values as its name, so it works by keyboard, touch and screen reader. Nothing depends on hovering.
- **In a new year,** the history opens on the newest year its stores have an offer in, so each store stays on last year until its first email of the new one. The years to choose from are those stores' own. See [Which stores are listed](#which-stores-are-listed).

### Which stores are listed

Every store with a percentage discount **this year or last** (`listedSince` in `useCases.ts`), in the picker, the all-stores table and the store pages. Until 2026-12-27 it was this year only, so on Jan 1 every store would have disappeared until its next discount. The figures are still this year's: in January a store can show "0 of 1" weeks above last year's history. In the all-stores table, only **Emails** counts both years.

**Biggest offers this week** still needs 5 weeks with a discount this year, so it's empty from Jan 1 until the fifth week of the year (Jan 25 in 2027), and fills in as stores reach 5.

### Store logos

A small logo beside a store's name in Biggest offers, the picker's list, the all-stores table, the store page and the Discounts tab's discount history (its chart, table and emails). The files are in `web/public/logos/`, named by store id (`gap.com.webp`), 96px square, about 1.5 KB each. They deploy with the site, and Cloudflare keeps copies for a day (`headers` in `next.config.ts`). A store without one shows its first letter, so **a new store works before it has a logo**.

To collect logos for new stores, from `web/`:

```powershell
node scripts/collect-logos.mjs                # stores without a logo yet
node scripts/collect-logos.mjs --only gap.com # this one again
```

It reads the store list from the live site and writes the files and `lib/logos.json`. **Look at the new files before committing:** a website's icon can be a campaign's, and a sender can be an email service. The corrections are at the top of the script: `WEBSITE` (the emails come from another domain) and `CHOICE` (use one source, or `"none"`).

### How it works

| File | Purpose |
|---|---|
| `web/core/domain/` | Pure rules, no I/O: `weeks.ts` (dates, Monday weeks and months in a time zone), `rules.ts` (a week's best, grouping a week's emails), `history.ts` (a store's best discount per month and week, keeping "no percentage" apart from "nothing on record"), `standout.ts` (picking and ordering the biggest offers of the last 7 days), `storeStats.ts` (one store's year: best exact and "up to" discounts, typical and quietest week, longest gap, the "Is X% good here?" ladder, month by month, other offers), `types.ts` (the response shapes) |
| `web/core/application/ports.ts` | What the use cases need: `DiscountReadRepository` (every method returns a promise) and `Clock` |
| `web/core/application/useCases.ts` | `getCompanies`, `getHistory`, `getDetails`, `getStoreProfile`, `getStoreTable`, `getStandouts`, built by `makeUseCases(repo, clock)`. All `async`: each reads the time zone once per request, and runs queries that don't depend on each other together |
| `web/infrastructure/postgres/PgDiscountReadRepository.ts` | Reads the public database. Its first comment lists what goes wrong silently when writing SQL there |
| `web/infrastructure/postgres/pool.ts` | The Postgres connections: at most 5, read-only, 5 seconds per query, and a restart of Postgres doesn't stop the site |
| `web/infrastructure/config.ts` | The one setting, from the environment variable `PUBLIC_DATABASE_URL` (see [Run it](#run-it)) |
| `web/composition.ts` | The composition root: opens the database, and builds the repository and use cases once (`services()`). Server-only. |
| `web/app/api/_lib/params.ts` | zod schemas for the query strings. Bad input gets a 400. |
| `web/app/api/_lib/respond.ts` | `respond()` waits for a route's work and turns the result into JSON with `Cache-Control: public, max-age=300`; bad input becomes a 400, a `NotFoundError` a 404, other errors a generic 500 with details in the server log only |
| `web/lib/categories.ts` | Display names for category keys |
| `web/lib/offer.ts` | An offer in a few words: its amount, what it's on, its conditions, and an email's pills |
| `web/app/api/companies/route.ts` | `GET /api/companies`: companies with percentage discounts this year or last, most emails first |
| `web/app/api/history/route.ts` | `GET /api/history?companies=gap.com,macys.com&year=2026`: one year of each company's best discount per month and per week within its month (max 5). `null` means offers without a percentage; a missing key means no offers on record. `year` is optional (by default the newest these companies have an offer in). Also returns the `years` they have offers in and `today`. Replaced `/api/series` on 2026-12-27 |
| `web/app/api/details/route.ts` | `GET /api/details?companies=gap.com&week=2026-11-23`: the emails and discount snippets for one week, or one month with `month=2026-11` instead of `week`. With both, only the week's days in that month |
| `web/app/api/stores/route.ts` | `GET /api/stores`: every store with a percentage discount this year or last, one row each, most emails first. Reads every store's deals in one query (about 0.3 s on 2026-12-05) |
| `web/app/api/standouts/route.ts` | `GET /api/standouts`: the biggest offers of the last 7 days, one per store, each with its typical week (`getStandouts`). Reads every store's deals like `/api/stores` (about 0.3 s on 2026-12-04) |
| `web/app/api/store/route.ts` | `GET /api/store?company=gap.com`: one store's year, summed up (see [Store statistics](#store-statistics)). 404 for a store with no percentage discount this year or last. |
| `web/app/layout.tsx`, `web/app/site.module.css` | The root layout: `<html>`, tab titles ("About · Past Discounts"), skip link, the line back to the portfolio, the one `<main>`, and the footer |
| `web/next.config.ts` | Next.js settings, and the redirects: `/past-discounts` and the pages under it to the root (307 for now); `/dividend-calculator` and the addresses under it to `DIVIDEND_TRACKER` (308) |
| `web/lib/profile.ts` | The owner's name, for the line at the top |
| `web/lib/routes.ts` | Where each page lives (`DISCOUNTS`, `STORES`, `ABOUT`, `PRIVACY`), the portfolio's address, and the old addresses the redirects use. Pages build links from it, `discountsHref` or `storeHref`; `tests/lib/links.test.ts` fails on a path written by hand |
| `web/app/about/page.tsx`, `web/app/privacy/page.tsx` | About and Privacy pages |
| `web/app/_components/DiscountHistory.tsx` | The [discount history](#discount-history): its place in the address, loading, the heading, the year/month stepper and the key |
| `web/app/_components/HistoryChart.tsx` / `HistoryTable.tsx` | Its bars (HTML and CSS, no chart library) and the same values as a table. Styles in `history.module.css` |
| `web/app/_components/WeekOffers.tsx` | A week's emails; exports `Email`, which Best weeks reuses |
| `web/lib/history.ts`, `web/lib/historyView.ts` | The history's columns, best months and wording; reading and writing its place in the address, and which week's emails open by themselves |
| `web/app/_components/SiteHeader.tsx` | The title, the tab's subtitle, and the Discounts / Stores tabs |
| `web/app/_components/Standouts.tsx` | the Discounts tab's "Biggest offers this week" strip |
| `web/app/_components/Dashboard.tsx` | The Discounts tab's state: selection (kept in the address), data loading. `web/app/page.tsx` renders it inside `<Suspense>` because it reads the address |
| `web/lib/discountsQuery.ts` | Reading and writing the Discounts tab's address (`?stores=gap.com`) |
| `web/app/stores/page.tsx`, `web/app/stores/[id]/page.tsx`, `_components/StoreIndex.tsx`, `_components/StoreView.tsx` | The Stores tab: the route files render the header and, inside `<Suspense>`, the client view (`StoreIndex` (the all-stores table) without a store, `StoreView` with one) |
| `web/app/_components/fetchJson.ts` | `getJson`, the API fetch both tabs use |
| `web/app/_components/CompanyPicker.tsx` | Searchable company picker; `single` for one store at a time (Stores tab) |
| `web/app/_components/page.module.css` | Styles shared by Past Discounts' pages |
| `web/lib/palette.ts` | The five store colors, for light and dark mode |
| `web/lib/format.ts` | How dates, percentages, dollars and store links are written |
| `web/lib/storeTable.ts` | Sorting the all-stores table |
| `web/lib/logos.ts`, `web/lib/logos.json` | A store's logo file, or its first letter; which stores have one |
| `web/scripts/collect-logos.mjs` | Collects the [store logos](#store-logos), by hand |
| `web/lib/storeText.ts` | The store page's words, written from the numbers: the header line, the Best figure, the weeks note, and the ladder's rows without repeats |

- **Scope and categories come from the database.** The dashboard used to guess Sitewide and Select items itself each time a week was opened. Now the scraper decides once when saving, and the dashboard shows what's stored, so both use the same rules (`classification.py`). A new category key gets a display name in `web/lib/categories.ts`; without one, the key itself is shown.
- **One company per sender domain.** Emails from `email.brooksbrothers.com` and `brooksbrothers.com` both count as Brooks Brothers. The displayed name is the sender name used most often.
- **Colors stay with a company.** Each company keeps its color while selected. A newly added company takes the first free color, so removing one never recolors the others. The five colors come from a palette checked for color-blind readability. Four of them are low-contrast on a white background, so the table view is there as an alternative.
- **The API routes always read fresh data.** With `cacheComponents` enabled, a route that doesn't read the request is run once at build time and its result is served from then on. `/api/companies`, `/api/stores` and `/api/standouts` call `connection()` to prevent that. `/api/history`, `/api/details` and `/api/store` read the query string, which already makes them run on every request. `respond()` hands Next.js's own "can't prerender this" signal back to Next.js (`unstable_rethrow`) instead of logging it as an error.
- **Clean architecture.** Imports point inward: `core/domain` imports nothing outside itself; `core/application` imports only the domain; `infrastructure/` never imports `app/` or the composition root; and only the API routes use `composition.ts`. `tests/architecture.test.ts` checks this. The use case tests pass in a fake repository and a fixed clock, so they need no database. `tests/infrastructure/` asks a small Postgres database, built with the exact tables from `migrations/public/` in `ingest/src/tracker/infrastructure/`, so a schema change on the Python side breaks a web test.
- **A store page is a static shell plus runtime data.** With `cacheComponents`, a dynamic route's `params` are runtime data, so `/stores/[id]` renders the header at build time and the store inside `<Suspense>` (`npm run build` lists it as a partial prerender). The page is a client view over `/api/store`, like the Discounts tab, because only API routes may use `composition.ts`.
- **"This year" is in Eastern time,** read from `meta.timezone` in the public database, so the website and the publisher always agree on dates and weeks.

### Store statistics

How `storeStats.ts` sums up one store's year of percentage discounts (`GET /api/store`).

| Figure | What it is |
|---|---|
| Best exact / best "up to" | The highest exact and the highest "up to" percentage, each with how many weeks reached it and the latest such week. |
| Weekly best | Each week's highest percentage, as on the chart. A week with no percentage discount has none. |
| Typical week | The median weekly best, over weeks that had one. On an even count it takes the lower middle value, so it's always a value that happened. |
| Quietest week | The lowest weekly best (the most recent week on a tie). Not the lowest deal ever sent: every big store's is a 10% sign-up offer. |
| Weeks with a deal | Weeks with a percentage discount, out of every week so far this year. |
| Longest gap | Most weeks in a row without one, between two weeks that had one. |
| Ladder | For 10%, 20%, … 90%: how many weeks' best reached it ("Is 30% good here?"). |
| Month by month | Best percentage per month, by the day each email arrived, and how many emails had one. The page no longer draws it (see [Discount history](#discount-history)). |
| Best weeks | The 5 weeks with the highest discount, one email each (the newest on a tie). |
| Dollar-off | Emails with one, the median flat amount (from 5 or more deals), and the 3 biggest weeks with their sentence. Amounts range from $1 to $8,000 across stores, so they're shown only with their context: a dollar amount with no sentence and not in the subject isn't among the 3. |
| Free shipping, BOGO | Emails with one. |

Typical week, quietest week and the ladder need **5 weeks with a percentage discount** (`MIN_WEEKS_FOR_TYPICAL`); below that they're empty and the page says there's too little to tell. On 2026-12-05 that's 39 of 136 stores. Everything counts "up to" offers; only Best keeps exact ones apart.

## Dividend Tracker

A separate project: https://dividends.carlcastillo.dev, in its own repository, `dividend-tracker`, with its own manual, database, settings and backup. It was built here as the **Dividend Calculator**, moved out on 2026-12-26, and its old code was then removed.

What's left here is a permanent redirect from `/dividend-calculator` and the addresses under it. Past Discounts has no sign-in, no secrets, and an API that only reads (`web/tests/api/publicRoutes.test.ts` checks that).

## Server

The public site, **https://pastdiscounts.carlcastillo.dev**, runs on a Hostinger VPS behind Cloudflare. Common tasks, from PowerShell on the PC:

```powershell
# Log in (as deploy; root login is off)
ssh discount-tracker

# Deploy what's on GitHub's main branch: pull, test, build, update the tables, restart
ssh discount-tracker /srv/discount-tracker/scripts/deploy.sh

# Rebuild the public database on the server (after changing publish.toml or reclassifying)
ssh discount-tracker sudo systemctl start discount-publish

# The website's log
ssh discount-tracker sudo journalctl -u discount-web -n 50
```

`publish.toml` on the server is `/etc/discount-tracker/publish.toml`. After editing it there (`sudo nano`), rebuild the public database.

The website's setting, `PUBLIC_DATABASE_URL`, is in `/etc/discount-tracker/web.env` (`sudo nano`, then `sudo systemctl restart discount-web`).

**Postgres on the server.** Postgres 18 runs there, shared with other projects, with no network port and no passwords: each system account connects over the local socket as the role of the same name. Past Discounts has two databases, made by `scripts/server-setup.sql`: `discounts_private` (full emails) and `discounts_public`. `tracker` owns both. `web`, the website's account, may only connect to the public one and only read it (`scripts/web-grants.sql`); `scripts/check-wall.sh` tests that on every deploy.

The server has used them since 2026-12-28, 12:29 PM Eastern. The old database files and their backups, on the server and the PC, were deleted on 2026-12-28.

In its log, "Failed with result" means a real crash; systemd starts the site again after 5 seconds. Before 2026-12-28 every deploy logged it too, because Next.js exits with code 143 when it's asked to stop (`SuccessExitStatus` in `deploy/systemd/discount-web.service`). `deploy.sh` doesn't install changes to files in `deploy/`; `scripts/server-setup.sh` does.

**Setup scripts.** The server is shared by several projects, so its setup is split in two, both safe to re-run as root:

- **The shared base** is `server/setup.sh` in the `carl-castillo-portfolio` repository: Postgres, Caddy's main config, security headers and log settings, the Cloudflare-only firewall, swap, and the 14-day limit on service logs. It runs first.
- **This project's parts** are `scripts/server-setup.sh` here: Postgres roles and databases, folders, settings files, systemd units, and the site file `deploy/caddy/past-discounts.caddy`, which goes to `/etc/caddy/sites/`. It installs that file with the base's `caddy-install.sh`, which checks the whole Caddy config before switching to it.

The server fetches new emails every morning and updates the site (see [Scheduled task](#scheduled-task)); it holds the main copy of the data.

If SSH stops working, Hostinger → VPS → **Browser terminal** works without it.

### The container images

[`.github/workflows/cd.yml`](../.github/workflows/cd.yml) packs the website and the scraper into two container images. **Nothing runs them yet**: the server is still updated with `deploy.sh`, and GitHub has no login to it. Added 2026-12-30.

| When | What happens |
|---|---|
| A pull request | Builds both images, side by side, and checks each against its own empty Postgres 18. Uploads nothing |
| A push to `main` | The same, then uploads the images it checked, named by the full commit id. There's no `latest` |

| | Website | Scraper |
|---|---|---|
| Uploaded to | `ghcr.io/senorezi/past-discounts-web` | `ghcr.io/senorezi/past-discounts-ingest` |
| Built by | [`web/Dockerfile`](../web/Dockerfile), on Node 22 | [`ingest/Dockerfile`](../ingest/Dockerfile), on Python 3.14 |
| Runs | All the time, on port 3000 | One `tracker` command, then stops. Without one, `tracker daily` |
| Checked by | Loading `/api/companies`, `/api/stores` and `/api/standouts`, as in `deploy.sh`, then the home page, one of its scripts and a logo | Running `tracker migrate`, then `tracker publish` |
| Needs when it starts | `PUBLIC_DATABASE_URL` | Both database addresses, `publish.toml`, and for Gmail `credentials.json` and `token.json` (see the settings under [Code structure](#code-structure)) |

- **The images are public, so no settings are in them.** Both `.dockerignore` files keep private files out when an image is built on the PC. The scraper's lets in only `pyproject.toml` and `src/`.
- **Neither runs as root.** The scraper saves a refreshed Gmail login to `token.json`, so the account it runs as must be able to write that file.
- **What the checks don't show:** the tables hold no emails or stores, so the checks show that each image starts and can use its databases, not that the numbers are right. The tests do that. Fetching from Gmail isn't checked, because the login never goes to GitHub.
- **The website's rights are the real ones:** it connects as `web`, with only the rights in `scripts/web-grants.sql`.
- **`BUILD_STANDALONE`** is set only in the website's Dockerfile. It makes `next.config.ts` ask Next.js for a self-contained copy of the site (`output: "standalone"`). The server's build doesn't set it, because `next start` doesn't support that output.
- **The upload** uses the token GitHub makes for each run, so there's no password to store. If the first upload of a new image says `denied`, re-run the job: that happened to the website's on 2026-12-30, while its package was being created.

## Google Cloud setup

The Gmail API needs an OAuth client in Google Cloud. The project's ID is in `credentials.json`.

1. Turned on the **Gmail API**.
2. Set up the sign-in screen (Google Auth Platform) with app name `discount-tracker-dev`. Renamed **Past Discounts** on 2026-12-04, with home page `https://pastdiscounts.com`, privacy policy `https://pastdiscounts.com/privacy` and authorized domain `pastdiscounts.com`.
3. Set the audience to **External**. It was first set to Internal, which blocked sign-in with `Error 403: org_internal`. Internal apps only allow accounts in the Cloud organization, and a personal @gmail.com account isn't in it.
4. Added the Gmail account as a **test user**.
5. Created an OAuth client of type **Desktop app** and saved it as `credentials.json`.

### Publishing status: In production (unverified)

Until 2026-12-04 the app was in **Testing**, where Google expires the login after **7 days**. Publishing needs a home page and privacy policy on a domain you own, which the public site now provides, so the app was published that day.

It's **unverified**: sign-in shows "Google hasn't verified this app" (click **Advanced → Go to Past Discounts (unsafe)**). That's expected. Verification is only needed for apps other people sign in to.

Logins made since publishing last until revoked, or until the Google account's password changes. The server's login is one of these. Logins made during Testing, like the PC's `token.json`, still expire after 7 days.

## Scheduled task

Since 2026-12-04 the daily run is on the server: **`discount-ingest.timer`** runs `tracker daily` (fetch new emails, then rebuild the public database) every day at **6:00 AM Eastern**, following daylight saving. A run missed while the server was off happens as soon as it's back. Each run starts from the newest stored email, so nothing is skipped.

```powershell
# When it runs next, and when it last ran
ssh discount-tracker systemctl list-timers discount-ingest.timer

# The last run's output (new emails, what was published)
ssh discount-tracker sudo journalctl -u discount-ingest -n 40

# Run it now
ssh discount-tracker sudo systemctl start discount-ingest
```

**Your PC's copy doesn't update by itself anymore.** To bring it up to date (for the dev server, say), run `.\scripts\pull-db.ps1` from the project folder. It replaces the PC's `discounts_private` with the server's and rebuilds `discounts_public`. It needs the two addresses in `ingest/.env` (see [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc)), and stops without changing anything if they're missing.

### Before: the Windows task (disabled)

Until 2026-12-04 the Windows Task Scheduler task **"Discount Tracker"** ran `.venv\Scripts\pythonw.exe discounts.py --log logs\discounts.log` daily in the early morning. It's **disabled** and can't run any more: `discounts.py` was deleted on 2026-12-28, and the folder it points to was renamed. It's safe to delete in Task Scheduler.

## Backfill

On 2026-12-03 the database was backfilled from 2026-01-01 with `--since 2026-01-01`:

- 23,317 emails fetched in about 4 hours 40 minutes.
- The first attempt stopped after 218 emails with `Quota exceeded ... Units per minute per user`. This project's per-minute Gmail limit is low: about 125 emails a minute.
- The script was changed to **wait 60 seconds and continue** when it hits the limit (up to 10 waits in a row) instead of stopping. The second run paused 177 times and completed.
- Each email is saved as soon as it's fetched, so an interrupted backfill can be restarted with the same command and continues where it left off.

## Maintenance

### If the Gmail login stops working

The Google app is published, so the server's login doesn't expire weekly. It stops working only if you **change your Google password** or revoke the app's access. The daily run then fails, and its log shows:

```
ERROR: Gmail sign-in has expired or been revoked. Run 'tracker auth' once to sign in again (on the PC: '.venv\Scripts\tracker auth').
```

To sign in again on the server:

1. In PowerShell, run `ssh -L 8765:localhost:8765 discount-tracker` and leave it open.
2. In another window, run:

   ```powershell
   ssh discount-tracker "sudo -u tracker bash -c 'set -a; . /etc/discount-tracker/tracker.env; set +a; /srv/discount-tracker/ingest/.venv/bin/tracker auth --no-browser --port 8765'"
   ```

3. Open the link it prints, then **Advanced → Go to Past Discounts (unsafe) → Continue**.

The next run catches up on everything missed.

### Restore a backup

`discount-backup.timer` saves the private database and `publish.toml` in `/var/lib/discount-tracker/backups` at 3:30 AM Eastern and keeps the newest 7 of each. The public database isn't backed up: `tracker publish` rebuilds it. To restore the newest backup, on the server:

```bash
sudo systemctl stop discount-ingest.timer discount-backup.timer
sudo -u tracker bash -c 'cd /; f=$(ls /var/lib/discount-tracker/backups/private-*.dump | tail -n 1); echo "$f"
  pg_restore -h /run/postgresql --clean --if-exists --exit-on-error --single-transaction -d discounts_private "$f"'
sudo systemctl start discount-publish
sudo systemctl start discount-ingest.timer discount-backup.timer
```

It happens in one transaction, so a failure leaves the database as it was. The next daily run fetches what arrived since the backup.

### Removing a sender

There are two ways, both set by domain in `publish.toml` (on the server: `/etc/discount-tracker/publish.toml`). A domain covers its subdomains (`mail.shop.com` is `shop.com`), and every business that sends through it: blocking `ccsend.com` blocks every business that uses Constant Contact.

| | `block` | `ignore` |
|---|---|---|
| On the website | never | never |
| In the private database | kept, and new emails are stored | new emails are skipped; `tracker forget` deletes stored ones |
| For | senders that say something about you (a bank, say) | senders that aren't stores (deal sites, apps, newsletters) |
| Undo | delete the line, run `tracker publish` | delete the line, then `tracker backfill --since 2026-01-01` fetches the deleted emails again from Gmail (hours; see [Backfill](#backfill)) |

To ignore a sender on the server, not at 6:00 AM Eastern. After `ssh discount-tracker`:

```bash
sudo nano /etc/discount-tracker/publish.toml    # add the domain to ignore
sudo systemctl start discount-backup            # a copy from just before
tracker() { sudo -u tracker bash -c "set -a; . /etc/discount-tracker/tracker.env; set +a; /srv/discount-tracker/ingest/.venv/bin/tracker $*"; }
tracker forget --report
tracker forget
sudo systemctl start discount-publish
```

Until `forget` runs, an ignored sender's stored emails are already off the website (`tracker publish` lists them as "on the ignore list"). Postgres reuses the deleted space for new emails, so nothing else is needed. An ignored email is still downloaded once to read its sender, because Gmail's search returns only ids; ingest and backfill print how many they skipped.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `Missing credentials.json` | The OAuth client file isn't in the project folder. Download it again from Google Cloud: Google Auth Platform → Clients. |
| `Error 403: org_internal` when signing in | App audience is set to Internal. Change it to External and add the account as a test user. |
| `access_denied` when signing in | The Gmail account isn't listed as a test user on the Audience page. |
| `sign-in has expired` in the log | The Google password changed or access was revoked. See [If the Gmail login stops working](#if-the-gmail-login-stops-working). |
| `Gmail rate limit reached; waiting 60s...` | Normal during large backfills. The script waits and continues. |
| `Can't open the Postgres database …` | Postgres isn't running, or the address is wrong. On the PC: the service `postgresql-x64-18`, and the addresses in `ingest/.env`. On the server: `systemctl status postgresql@18-main`. |
| `… is missing 0002_….sql. Run: tracker migrate` | The code is newer than the tables. On the PC run `tracker migrate`; on the server, `deploy.sh` does it. |
| `TRACKER_PRIVATE_DATABASE_URL isn't set`, or the public one | The address is missing from `ingest/.env` (on the server, `/etc/discount-tracker/tracker.env`). See [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc). |
| Every page of the website shows an error, and its log says `PUBLIC_DATABASE_URL isn't set` | The address is missing from `web/.env.local` (on the server, `/etc/discount-tracker/web.env`). Restart the website after adding it. |
| `TRACKER_TEST_DATABASE_URL isn't set` in the tests | See [Setting up Postgres on the PC](#setting-up-postgres-on-the-pc). |
| No new data on the site for a day | Check the timer and the last run's log (see [Scheduled task](#scheduled-task)): `ssh discount-tracker sudo journalctl -u discount-ingest -n 40`. |
| Emoji show as `?` | Display issue in some consoles. The database stores the correct characters. |
