"""Postgres storage for emails and the discounts found in them (implements EmailRepository).

This is the private database: it holds full email text, so only the scraper may
connect to it. The website reads the public one (postgres_public.py).
"""

from collections.abc import Iterable, Iterator
from datetime import datetime, timezone
from itertools import batched

from psycopg.rows import dict_row

from tracker.application.ports import EmailUpdate, Totals
from tracker.domain.conditions import CONDITIONS
from tracker.domain.models import FROM_PHRASE, CategoryTag, Discount, Email, StoredEmail
from tracker.infrastructure.migrate import PRIVATE
from tracker.infrastructure.postgres import clean, open_migrated

BATCH = 500  # emails per transaction in apply_updates, and rows per trip when streaming

EMAIL_COLUMNS = ("e.gmail_id, e.sender_name, e.sender_email, e.subject, e.snippet, e.body_text, e.html_extras, "
                 "e.received_at, e.is_promotion")


def _to_second(moment: datetime) -> datetime:
    """Gmail gives milliseconds; times are kept in whole seconds."""
    return moment.astimezone(timezone.utc).replace(microsecond=0)


def _email(row: dict) -> Email:
    return Email(
        gmail_id=row["gmail_id"], sender_name=row["sender_name"], sender_email=row["sender_email"],
        subject=row["subject"], snippet=row["snippet"], body_text=row["body_text"],
        html_extras=row["html_extras"], received_at=row["received_at"], is_promotion=row["is_promotion"],
    )


class PostgresEmailRepository:
    """The connection has no transaction open between calls, because a backfill can wait
    a minute for Gmail. Each write starts its own."""

    def __init__(self, url: str, read_only: bool = False, batch_size: int = BATCH):
        """Open the database. With read_only, Postgres itself refuses any change."""
        self._batch_size = batch_size
        self._conn = open_migrated(url, PRIVATE, read_only)

    def close(self) -> None:
        self._conn.close()

    # -- reads ---------------------------------------------------------------

    def newest_received_at(self) -> datetime | None:
        return self._conn.execute("SELECT max(received_at) FROM emails").fetchone()[0]

    def oldest_received_at(self) -> datetime | None:
        return self._conn.execute("SELECT min(received_at) FROM emails").fetchone()[0]

    def has(self, gmail_id: str) -> bool:
        return self._conn.execute("SELECT 1 FROM emails WHERE gmail_id = %s", (gmail_id,)).fetchone() is not None

    def all_emails(self) -> list[StoredEmail]:
        with self._conn.cursor(row_factory=dict_row) as cur:
            cur.execute(f"SELECT e.id, {EMAIL_COLUMNS} FROM emails e ORDER BY e.id")
            return [StoredEmail(row["id"], _email(row)) for row in cur]

    def senders(self) -> list[tuple[int, str]]:
        return self._conn.execute("SELECT id, sender_email FROM emails ORDER BY id").fetchall()

    def emails_with_discounts(self) -> Iterator[tuple[Email, list[Discount]]]:
        # A named cursor stays on the server, so the emails' text arrives a batch at a time.
        with self._conn.transaction(), self._conn.cursor("emails_with_discounts", row_factory=dict_row) as rows:
            rows.itersize = BATCH
            rows.execute(
                f"""SELECT e.id AS email_id, {EMAIL_COLUMNS},
                           d.kind, d.value, d.is_up_to, d.code, d.raw_text, d.source, d.scope, d.items,
                           ARRAY(SELECT ARRAY[category, method] FROM discount_categories
                                 WHERE discount_id = d.id) AS categories,
                           ARRAY(SELECT condition FROM discount_conditions WHERE discount_id = d.id) AS conditions
                    FROM discounts d JOIN emails e ON e.id = d.email_id
                    ORDER BY e.id, d.id"""
            )
            current_id, email, discounts = None, None, []
            for row in rows:
                if row["email_id"] != current_id:
                    if email is not None:
                        yield email, discounts
                    current_id, email, discounts = row["email_id"], _email(row), []
                discounts.append(Discount(
                    kind=row["kind"], raw_text=row["raw_text"], value=row["value"], is_up_to=row["is_up_to"],
                    code=row["code"], source=row["source"], scope=row["scope"], items=row["items"],
                    # Named categories first, like the dashboard shows them.
                    categories=sorted((CategoryTag(*pair) for pair in row["categories"]),
                                      key=lambda t: (t.method != FROM_PHRASE, t.category)),
                    conditions=sorted(row["conditions"], key=CONDITIONS.index),
                ))
            if email is not None:
                yield email, discounts

    def kind_counts(self) -> dict[str, int]:
        return dict(self._conn.execute("SELECT kind, count(*) FROM discounts GROUP BY kind").fetchall())

    def totals(self) -> Totals:
        return Totals(*self._conn.execute(
            """SELECT (SELECT count(*) FROM emails),
                      (SELECT count(DISTINCT email_id) FROM discounts),
                      (SELECT count(*) FROM discounts)"""
        ).fetchone())

    # -- writes --------------------------------------------------------------

    def save(self, email: Email, discounts: list[Discount]) -> int:
        with self._conn.transaction():
            self._conn.execute(
                """INSERT INTO emails
                   (gmail_id, sender_name, sender_email, subject, snippet, body_text, html_extras,
                    received_at, is_promotion)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT (gmail_id) DO NOTHING""",
                (email.gmail_id, clean(email.sender_name), clean(email.sender_email), clean(email.subject),
                 clean(email.snippet), clean(email.body_text), clean(email.html_extras),
                 _to_second(email.received_at), email.is_promotion),
            )
            email_id = self._conn.execute("SELECT id FROM emails WHERE gmail_id = %s", (email.gmail_id,)).fetchone()[0]
            self._insert_discounts(email_id, discounts)
        return email_id

    def apply_updates(self, updates: Iterable[EmailUpdate]) -> Iterator[int]:
        done = 0
        # Each batch is worked out in full before its transaction starts.
        for batch in batched(updates, self._batch_size):
            with self._conn.transaction():
                for u in batch:
                    if u.text_changed:
                        self._conn.execute("UPDATE emails SET snippet = %s, body_text = %s WHERE id = %s",
                                           (clean(u.snippet), clean(u.body_text), u.email_id))
                    self._conn.execute("DELETE FROM discounts WHERE email_id = %s", (u.email_id,))
                    self._insert_discounts(u.email_id, u.discounts)
            done += len(batch)
            yield done

    def delete(self, email_ids: list[int]) -> int:
        # ON DELETE CASCADE removes their discounts, categories and conditions.
        return self._conn.execute("DELETE FROM emails WHERE id = ANY(%s)", (list(email_ids),)).rowcount

    def set_promotions(self, promotion_ids: set[str], since: datetime) -> int:
        return self._conn.execute(
            "UPDATE emails SET is_promotion = (gmail_id = ANY(%s::text[])) WHERE received_at >= %s",
            (list(promotion_ids), _to_second(since)),
        ).rowcount

    def _insert_discounts(self, email_id: int, discounts: list[Discount]) -> None:
        """Insert an email's discounts with their categories and conditions. Call inside a transaction."""
        for d in discounts:
            inserted = self._conn.execute(
                """INSERT INTO discounts (email_id, kind, value, is_up_to, code, raw_text, source, scope, items)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                   ON CONFLICT ON CONSTRAINT discounts_offer DO NOTHING RETURNING id""",
                (email_id, d.kind, d.value, d.is_up_to, clean(d.code), clean(d.raw_text), d.source, d.scope,
                 clean(d.items)),
            ).fetchone()
            if inserted is None:
                continue
            for tag in d.categories:
                self._conn.execute(
                    """INSERT INTO discount_categories (discount_id, category, method) VALUES (%s, %s, %s)
                       ON CONFLICT DO NOTHING""", (inserted[0], tag.category, tag.method))
            for condition in d.conditions:
                self._conn.execute("INSERT INTO discount_conditions (discount_id, condition) VALUES (%s, %s)",
                                   (inserted[0], condition))
