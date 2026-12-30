"""Applies migrations/<database>/NNNN_name.sql in order, each in its own transaction,
and records them in schema_migrations so each is applied once.

The files are part of the package, because the server runs an installed copy of it.
To change a table, add a file; never edit one that a database already has.
"""

import re
from collections import Counter
from pathlib import Path

import psycopg

PRIVATE = Path(__file__).with_name("migrations") / "private"
PUBLIC = Path(__file__).with_name("migrations") / "public"

_NUMBERED = re.compile(r"^(\d{4})_[a-z0-9_]+\.sql$")
_LOCK_KEY = 7_315_010  # pg_advisory_lock: one migrator at a time per database


class MigrationError(Exception):
    pass


def _files(folder: Path) -> list[Path]:
    files = sorted(folder.glob("*.sql"))
    for file in files:
        if not _NUMBERED.match(file.name):
            raise MigrationError(f"{file.name}: migrations are named NNNN_name.sql")
    for number, count in Counter(file.name[:4] for file in files).items():
        if count > 1:
            raise MigrationError(f"Two migrations are numbered {number}")
    if not files:
        raise MigrationError(f"No migrations in {folder}")
    return files


def _applied(conn: psycopg.Connection) -> set[str]:
    if conn.execute("SELECT to_regclass('public.schema_migrations')").fetchone()[0] is None:
        return set()
    return {row[0] for row in conn.execute("SELECT name FROM public.schema_migrations")}


def pending(conn: psycopg.Connection, folder: Path) -> list[str]:
    """The files this database hasn't had yet."""
    done = _applied(conn)
    return [file.name for file in _files(folder) if file.name not in done]


def migrate(conn: psycopg.Connection, folder: Path) -> list[str]:
    """Applies what's missing and returns the names. A failing file is rolled back
    entirely and stops the run; the files before it stay applied."""
    if not conn.autocommit:
        raise ValueError("migrate needs an autocommit connection (it manages its own transactions)")
    files = {file.name: file for file in _files(folder)}
    conn.execute("SELECT pg_advisory_lock(%s)", (_LOCK_KEY,))
    try:
        conn.execute("CREATE TABLE IF NOT EXISTS public.schema_migrations ("
                     " name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())")
        applied = pending(conn, folder)
        for name in applied:
            try:
                with conn.transaction():
                    conn.execute(files[name].read_text(encoding="utf-8"))
                    conn.execute("INSERT INTO public.schema_migrations (name) VALUES (%s)", (name,))
            except psycopg.Error as error:
                raise MigrationError(f"{name} failed: {error}") from error
        return applied
    finally:
        conn.execute("SELECT pg_advisory_unlock(%s)", (_LOCK_KEY,))
