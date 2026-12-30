-- What the website may read in discounts_public: everything published, and nothing else.
-- Run by deploy.sh as tracker, which owns the tables, after each migration. Safe to repeat:
-- it takes everything back first, so a line removed here is a right removed there.
BEGIN;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM web;
GRANT USAGE ON SCHEMA public TO web;
GRANT SELECT ON companies, emails, deals, deal_categories, deal_conditions, meta TO web;
COMMIT;
