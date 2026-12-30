"""Connecting to Postgres: shared by both databases' adapters and the migrations."""

from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict

from tracker.infrastructure.migrate import pending


class DatabaseError(Exception):
    """The database can't be used as it is; the message says what to do."""


def is_address(text: str) -> bool:
    return text.startswith(("postgresql://", "postgres://"))


def database_name(url: str) -> str:
    """The database's name alone: an address can hold a password, so it's never printed."""
    return conninfo_to_dict(url).get("dbname") or "Postgres"


def connect(url: str, read_only: bool = False) -> psycopg.Connection:
    """Opens a connection with no transaction of its own; the caller starts each one."""
    options = "-c timezone=UTC"
    if read_only:
        options += " -c default_transaction_read_only=on"
    try:
        return psycopg.connect(url, autocommit=True, connect_timeout=10, options=options)
    except psycopg.OperationalError as error:
        reason = str(error).strip().splitlines()[0]
        raise DatabaseError(f"Can't open the Postgres database {database_name(url)}: {reason}") from None


def open_migrated(url: str, migrations: Path, read_only: bool = False) -> psycopg.Connection:
    """A connection to a database whose tables are the ones this code expects."""
    conn = connect(url, read_only)
    missing = pending(conn, migrations)
    if missing:
        conn.close()
        raise DatabaseError(f"The Postgres database {database_name(url)} is missing {', '.join(missing)}. "
                            "Run: tracker migrate")
    return conn


def clean(text: str | None) -> str | None:
    """Text without NUL characters. Postgres refuses them, and an email can contain one."""
    return text.replace("\0", "") if text else text
