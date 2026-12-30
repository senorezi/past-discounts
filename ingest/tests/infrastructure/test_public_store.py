"""What PublicStore promises, and what only the Postgres one does."""

from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

import psycopg
import pytest

from tests.application.fakes import make_email
from tracker.domain.detection import find_discounts
from tracker.domain.publishing import PublishRules, build_snapshot
from tracker.domain.redaction import Redactor
from tracker.infrastructure.postgres import DatabaseError
from tracker.infrastructure.postgres_public import PostgresPublicStore

NOW = datetime(2026, 12, 4, 20, tzinfo=timezone.utc)


def snapshot(subjects):
    items = []
    for i, s in enumerate(subjects):
        e = make_email(f"g{i}", s, is_promotion=True, sender_name="Shop",
                       received_at=datetime(2026, 12, 1, 15, tzinfo=timezone.utc))
        items.append((e, find_discounts(e)))
    return build_snapshot(items, PublishRules(min_emails=1), Redactor([]), ZoneInfo("America/New_York"),
                          "America/New_York")


def test_replaces_everything(public_db):
    store = public_db.open()
    store.replace(snapshot(["40% off rugs", "Up to 60% off sitewide"]), NOW)
    store.replace(snapshot(["30% off tees with code TEES"]), NOW)

    assert public_db.rows("SELECT id, name, emails FROM companies") == [("example.com", "Shop", 1)]
    [(company, local_date, week, subject)] = public_db.rows("SELECT company_id, local_date, week, subject FROM emails")
    assert (company, str(local_date), str(week), subject) == (
        "example.com", "2026-12-01", "2026-11-30", "30% off tees with code TEES")
    assert public_db.rows("SELECT kind, value, is_up_to, items, in_subject, context_match FROM deals") == [
        ("percent_off", 30.0, False, "tees", True, None)]
    assert public_db.rows("SELECT category, from_sender FROM deal_categories") == [("apparel", False)]
    assert public_db.rows("SELECT condition FROM deal_conditions") == [("code",)]
    assert dict(public_db.rows("SELECT key, value FROM meta")) == {
        "schema_version": "1", "published_at": "2026-12-04T20:00:00Z", "timezone": "America/New_York"}


def test_can_publish_nothing(public_db):
    store = public_db.open()
    store.replace(snapshot(["40% off rugs"]), NOW)
    store.replace(snapshot([]), NOW)
    assert public_db.rows("SELECT * FROM emails") == []


def test_postgres_stores_real_dates_and_times(public_url):
    store = PostgresPublicStore(public_url)
    store.replace(snapshot(["40% off rugs"]), NOW)
    with psycopg.connect(public_url) as conn:
        assert conn.execute("SELECT received_at, local_date, week FROM emails").fetchone() == (
            datetime(2026, 12, 1, 15, tzinfo=timezone.utc), date(2026, 12, 1), date(2026, 11, 30))
    store.close()


def test_postgres_readers_see_the_old_version_until_a_publish_commits(public_url):
    store = PostgresPublicStore(public_url)
    store.replace(snapshot(["40% off rugs"]), NOW)
    subjects = []
    with psycopg.connect(public_url, autocommit=True) as website:
        website.execute("SET statement_timeout = '3s'")  # a reader that had to wait would fail here

        def look(*_):
            subjects.append(website.execute("SELECT subject FROM emails").fetchall())

        write = store._write

        def write_then_look(*args):
            write(*args)
            look()  # everything is written, nothing is committed

        store._write = write_then_look
        store.replace(snapshot(["30% off tees"]), NOW)
        look()
    assert subjects == [[("40% off rugs",)], [("30% off tees",)]]
    store.close()


def test_postgres_a_failed_publish_leaves_the_old_version(public_url):
    store = PostgresPublicStore(public_url)
    store.replace(snapshot(["40% off rugs"]), NOW)
    broken = snapshot(["30% off tees"])
    broken.companies.clear()  # its email now belongs to no company
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        store.replace(broken, NOW)
    with psycopg.connect(public_url) as conn:
        assert conn.execute("SELECT subject FROM emails").fetchall() == [("40% off rugs",)]
    store.close()


def test_postgres_says_to_migrate_an_empty_database(empty_url):
    with pytest.raises(DatabaseError, match="tracker migrate"):
        PostgresPublicStore(empty_url)
