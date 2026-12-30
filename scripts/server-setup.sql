-- Run by server-setup.sh as postgres. Safe to repeat: each part is made only if missing.
-- No passwords: each role connects over the local socket as the system account of the
-- same name (Ubuntu's default pg_hba.conf: "local all all peer").

-- The scraper owns both databases. CREATEDB is for the tests, which deploy.sh runs in
-- throwaway databases next to them.
SELECT 'CREATE ROLE tracker LOGIN CREATEDB'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tracker') \gexec

-- The website. What it may read is in web-grants.sql, once the tables exist.
SELECT 'CREATE ROLE web LOGIN CONNECTION LIMIT 20'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'web') \gexec
ALTER ROLE web SET default_transaction_read_only = on;
ALTER ROLE web SET statement_timeout = '5s';

-- Two databases, not one with two parts: a wrong right on a table can't show the
-- website an email, because it can't connect to the database that holds them.
-- Postgres's own C.UTF-8, not the operating system's: an Ubuntu upgrade can change how the
-- system sorts text, which would corrupt the indexes on text columns.
SELECT format($$CREATE DATABASE %I OWNER tracker TEMPLATE template0 ENCODING 'UTF8'
                LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LC_COLLATE 'C' LC_CTYPE 'C'$$, name)
FROM unnest(ARRAY['discounts_private', 'discounts_public']) AS name
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = name) \gexec

-- Only the accounts named here may connect. This also keeps out another project's backup
-- account, which can read every table of any database it can connect to.
REVOKE ALL ON DATABASE discounts_private, discounts_public FROM PUBLIC;
REVOKE ALL ON DATABASE discounts_private FROM web;
GRANT CONNECT ON DATABASE discounts_public TO web;
