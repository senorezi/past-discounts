-- The public database (discounts_public): only what the website may show.
-- `tracker publish` rebuilds every row; the website can only read.
-- Ids are integer, not bigint: Node's driver returns bigint as text.

CREATE TABLE companies (
    id      text PRIMARY KEY,                          -- sender domain, e.g. brooksbrothers.com
    name    text NOT NULL,                             -- the display name it uses most often
    emails  integer NOT NULL                           -- published emails, all time
);

CREATE TABLE emails (
    id          integer PRIMARY KEY,                   -- changes on every publish; not the Gmail id
    company_id  text NOT NULL REFERENCES companies (id),
    received_at timestamptz NOT NULL,
    local_date  date NOT NULL,                         -- in the site's time zone (meta.timezone)
    week        date NOT NULL,                         -- Monday of local_date's week
    subject     text NOT NULL                          -- personal details removed
);
CREATE INDEX idx_emails_company_week ON emails (company_id, week);
CREATE INDEX idx_emails_local_date ON emails (local_date);

CREATE TABLE deals (
    id             integer PRIMARY KEY,
    email_id       integer NOT NULL REFERENCES emails (id),
    kind           text NOT NULL,                      -- percent_off | amount_off | free_shipping | bogo (no promo codes)
    value          double precision,
    is_up_to       boolean NOT NULL,
    raw_text       text NOT NULL,
    scope          text,                               -- sitewide | sale | select | category | NULL
    items          text,                               -- personal details removed
    in_subject     boolean NOT NULL,                   -- the discount's text appears in the subject
    context_before text,                               -- the sentence around the discount, personal details removed
    context_match  text,
    context_after  text
);
CREATE INDEX idx_deals_email ON deals (email_id);

CREATE TABLE deal_categories (
    deal_id     integer NOT NULL REFERENCES deals (id),
    category    text NOT NULL,
    from_sender boolean NOT NULL,                      -- guessed from what the store usually sells
    PRIMARY KEY (deal_id, category)
);
CREATE INDEX idx_deal_categories_category ON deal_categories (category);

CREATE TABLE deal_conditions (
    deal_id   integer NOT NULL REFERENCES deals (id),
    condition text NOT NULL,                           -- code | store_card | sign_up | ... (domain/conditions.py)
    PRIMARY KEY (deal_id, condition)
);

CREATE TABLE meta (
    key   text PRIMARY KEY,                            -- schema_version | published_at | timezone
    value text NOT NULL
);
