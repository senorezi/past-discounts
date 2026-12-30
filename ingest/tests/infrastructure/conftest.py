"""The two adapters under test, each on its own throwaway Postgres database (see tests/conftest.py)."""

import psycopg
import pytest

from tracker.infrastructure.postgres_private import PostgresEmailRepository
from tracker.infrastructure.postgres_public import PostgresPublicStore


class Database:
    """One database: `open()` gives the adapter under test, `rows()` looks behind its back."""

    def __init__(self, adapter, url: str):
        self._adapter, self.url = adapter, url
        self._opened = []

    def open(self, **options):
        self._opened.append(self._adapter(self.url, **options))
        return self._opened[-1]

    def rows(self, query: str) -> list[tuple]:
        with psycopg.connect(self.url) as conn:
            return conn.execute(query).fetchall()

    def close(self):
        for adapter in self._opened:
            adapter.close()


@pytest.fixture
def private_db(private_url):
    db = Database(PostgresEmailRepository, private_url)
    yield db
    db.close()


@pytest.fixture
def public_db(public_url):
    db = Database(PostgresPublicStore, public_url)
    yield db
    db.close()
