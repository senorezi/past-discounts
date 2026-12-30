"""Run read-only SQL against one of the PC's two databases and print a table.

Usage, from anywhere:
    .venv\\Scripts\\python .claude\\skills\\cc-info\\query.py public "SELECT * FROM meta"
    .venv\\Scripts\\python .claude\\skills\\cc-info\\query.py private "SELECT ..." "SELECT ..."

`public` and `private` are the databases `tracker` uses: the Postgres addresses in
ingest/.env. Both are opened read-only, so nothing can be written by mistake.
Each argument after the first is one statement; each prints its own table.
"""

import os
import sys
from pathlib import Path

from tracker.infrastructure.config import Settings, SettingsError
from tracker.infrastructure.postgres import DatabaseError, connect, database_name

ROOT = Path(__file__).resolve().parents[3]
MAX_WIDTH = 60  # long cells (email bodies, JSON) are cut so the table stays readable


def cell(value: object) -> str:
    text = "NULL" if value is None else str(value).replace("\n", " ")
    return text if len(text) <= MAX_WIDTH else text[: MAX_WIDTH - 1] + "…"


def show(connection, sql: str) -> None:
    cursor = connection.execute(sql)
    headers = [column[0] for column in cursor.description or []]
    print(f"> {sql}")
    if not headers:
        print("(no result columns)\n")
        return
    rows = [[cell(value) for value in row] for row in cursor.fetchall()]
    widths = [max(len(h), *(len(r[i]) for r in rows)) if rows else len(h) for i, h in enumerate(headers)]
    print(" | ".join(h.ljust(w) for h, w in zip(headers, widths)))
    print("-+-".join("-" * w for w in widths))
    for row in rows:
        print(" | ".join(v.ljust(w) for v, w in zip(row, widths)))
    print(f"({len(rows)} row{'s' if len(rows) != 1 else ''})\n")


def open_database(name: str):
    if name not in ("public", "private"):
        raise DatabaseError(f"Choose public or private, not {name}")
    address = getattr(Settings.from_env({"TRACKER_HOME": str(ROOT), **os.environ}), name)
    print(f"Reading Postgres, {database_name(address)}\n")
    return connect(address, read_only=True)


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        connection = open_database(sys.argv[1])
    except (DatabaseError, SettingsError) as error:
        print(error)
        return 1
    try:
        for sql in sys.argv[2:]:
            show(connection, sql)
    finally:
        connection.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
