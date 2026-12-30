"""The public database the website reads, in Postgres (implements PublicStore).

Holds only what the site may show. Rebuilt whole by `tracker publish` in one
transaction: the website keeps reading the previous version until it commits.
"""

from collections.abc import Iterable
from datetime import datetime, timezone

from tracker.domain.models import FROM_SENDER
from tracker.domain.publishing import Snapshot
from tracker.infrastructure.migrate import PUBLIC
from tracker.infrastructure.postgres import clean, open_migrated

SCHEMA_VERSION = "1"
TABLES = ("deal_conditions", "deal_categories", "deals", "emails", "companies", "meta")  # in the order to empty them
_LOCK_KEY = 7_315_011  # one publish at a time


def _to_second(moment: datetime) -> datetime:
    return moment.astimezone(timezone.utc).replace(microsecond=0)


class PostgresPublicStore:
    def __init__(self, url: str):
        self._conn = open_migrated(url, PUBLIC)

    def close(self) -> None:
        self._conn.close()

    def replace(self, snapshot: Snapshot, published_at: datetime) -> None:
        with self._conn.transaction():
            self._conn.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
            # Not TRUNCATE: it would make the website wait until the publish is done.
            for table in TABLES:
                self._conn.execute(f"DELETE FROM {table}")
            self._write(snapshot, published_at)
        # Every row is new: free the old ones and tell the query planner what's there now.
        self._conn.execute(f"VACUUM (ANALYZE) {', '.join(TABLES)}")

    def _write(self, snapshot: Snapshot, published_at: datetime) -> None:
        emails, deals, categories, conditions = [], [], [], []
        for email_id, e in enumerate(snapshot.emails, 1):
            emails.append((email_id, e.company_id, _to_second(e.received_at), e.local_date, e.week, clean(e.subject)))
            for d in e.deals:
                deal_id, ctx = len(deals) + 1, d.context
                deals.append((deal_id, email_id, d.kind, d.value, d.is_up_to, clean(d.raw_text), d.scope,
                              clean(d.items), d.in_subject, ctx and clean(ctx.before), ctx and clean(ctx.match),
                              ctx and clean(ctx.after)))
                methods = {}
                for tag in d.categories:
                    methods.setdefault(tag.category, tag.method)
                categories += [(deal_id, category, method == FROM_SENDER) for category, method in methods.items()]
                conditions += [(deal_id, key) for key in d.conditions]

        self._copy("companies (id, name, emails)", ((c.id, clean(c.name), c.emails) for c in snapshot.companies))
        self._copy("emails (id, company_id, received_at, local_date, week, subject)", emails)
        self._copy("deals (id, email_id, kind, value, is_up_to, raw_text, scope, items, in_subject,"
                   " context_before, context_match, context_after)", deals)
        self._copy("deal_categories (deal_id, category, from_sender)", categories)
        self._copy("deal_conditions (deal_id, condition)", conditions)
        self._copy("meta (key, value)", [
            ("schema_version", SCHEMA_VERSION),
            ("published_at", _to_second(published_at).strftime("%Y-%m-%dT%H:%M:%SZ")),
            ("timezone", snapshot.timezone),
        ])

    def _copy(self, target: str, rows: Iterable[tuple]) -> None:
        with self._conn.cursor() as cur, cur.copy(f"COPY {target} FROM STDIN") as copy:
            for row in rows:
                copy.write_row(row)
