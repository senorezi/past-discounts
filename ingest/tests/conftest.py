"""Throwaway Postgres databases for the tests that need one.

They're created next to TRACKER_TEST_DATABASE_URL (from the environment, or ingest/.env)
for each run, and dropped at the end. Without the setting those tests fail with
instructions instead of skipping: a green run must mean the queries ran on Postgres.
"""

import os
import uuid
from pathlib import Path

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import make_conninfo

from tracker.infrastructure.config import read_env_file
from tracker.infrastructure.migrate import PRIVATE, PUBLIC, migrate

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
SETTING = "TRACKER_TEST_DATABASE_URL"

HOW_TO = f"""{SETTING} isn't set.

These tests need Postgres. Create the role once (it asks for the postgres password):
  & "C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe" -U postgres -c "CREATE ROLE tracker LOGIN CREATEDB PASSWORD 'choose-one';" -c "CREATE DATABASE discounts_private OWNER tracker;" -c "CREATE DATABASE discounts_public OWNER tracker;"
then copy ingest/.env.example to ingest/.env and fill in the password."""

# As on the server: UTF-8, and text sorted by character code, whatever this computer's language is.
CREATE = sql.SQL("CREATE DATABASE {} TEMPLATE template0 ENCODING 'UTF8' "
                 "LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C'")


@pytest.fixture(scope="session")
def new_database():
    """Creates empty databases, dropped at the end of the run. Returns each one's address."""
    base = os.environ.get(SETTING) or read_env_file(ENV_FILE).get(SETTING)
    if not base:
        pytest.fail(HOW_TO, pytrace=False)
    names = []
    with psycopg.connect(base, autocommit=True) as admin:

        def create() -> str:
            name = f"tracker_test_{uuid.uuid4().hex[:12]}"
            admin.execute(CREATE.format(sql.Identifier(name)))
            names.append(name)
            return make_conninfo(base, dbname=name)

        try:
            yield create
        finally:
            for name in names:
                admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))


def _migrated(url: str, folder: Path) -> str:
    with psycopg.connect(url, autocommit=True) as conn:
        migrate(conn, folder)
    return url


@pytest.fixture(scope="session")
def _private_database(new_database):
    return _migrated(new_database(), PRIVATE)


@pytest.fixture(scope="session")
def _public_database(new_database):
    return _migrated(new_database(), PUBLIC)


@pytest.fixture(scope="session")
def _empty_database(new_database):
    return new_database()


@pytest.fixture
def empty_url(_empty_database):
    """The address of a database with no tables at all."""
    with psycopg.connect(_empty_database, autocommit=True) as conn:
        conn.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public")
    return _empty_database


@pytest.fixture
def private_url(_private_database):
    """The address of a private database with empty tables."""
    with psycopg.connect(_private_database, autocommit=True) as conn:
        conn.execute("TRUNCATE emails, discounts, discount_categories, discount_conditions RESTART IDENTITY")
    return _private_database


@pytest.fixture
def public_url(_public_database):
    """The address of a public database with empty tables."""
    with psycopg.connect(_public_database, autocommit=True) as conn:
        conn.execute("TRUNCATE companies, emails, deals, deal_categories, deal_conditions, meta")
    return _public_database
