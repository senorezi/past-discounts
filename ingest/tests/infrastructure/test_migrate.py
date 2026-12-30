import psycopg
import pytest

from tracker.infrastructure.migrate import PRIVATE, PUBLIC, MigrationError, migrate, pending


@pytest.fixture
def conn(empty_url):
    with psycopg.connect(empty_url, autocommit=True) as conn:
        yield conn


def tables(conn):
    return {r[0] for r in conn.execute("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")}


def write(folder, **files):
    for name, text in files.items():
        (folder / f"{name}.sql").write_text(text, encoding="utf-8")


def test_applies_files_in_order_once(conn, tmp_path):
    write(tmp_path, **{"0002_fill": "INSERT INTO a VALUES (1)", "0001_a": "CREATE TABLE a (n int)"})
    assert pending(conn, tmp_path) == ["0001_a.sql", "0002_fill.sql"]
    assert migrate(conn, tmp_path) == ["0001_a.sql", "0002_fill.sql"]
    assert pending(conn, tmp_path) == [] == migrate(conn, tmp_path)
    write(tmp_path, **{"0003_more": "INSERT INTO a VALUES (2)"})
    assert migrate(conn, tmp_path) == ["0003_more.sql"]
    assert conn.execute("SELECT n FROM a ORDER BY n").fetchall() == [(1,), (2,)]


def test_a_failing_file_leaves_nothing_and_stops(conn, tmp_path):
    write(tmp_path, **{"0001_a": "CREATE TABLE a (n int)", "0002_b": "CREATE TABLE b (n int); SELECT nonsense",
                       "0003_c": "CREATE TABLE c (n int)"})
    with pytest.raises(MigrationError, match="0002_b.sql"):
        migrate(conn, tmp_path)
    assert tables(conn) == {"schema_migrations", "a"}
    assert pending(conn, tmp_path) == ["0002_b.sql", "0003_c.sql"]


def test_refuses_a_file_without_a_number(conn, tmp_path):
    write(tmp_path, notes="SELECT 1")
    with pytest.raises(MigrationError, match="notes.sql"):
        migrate(conn, tmp_path)


def test_refuses_two_files_with_the_same_number(conn, tmp_path):
    write(tmp_path, **{"0001_a": "SELECT 1", "0001_b": "SELECT 1"})
    with pytest.raises(MigrationError, match="0001"):
        migrate(conn, tmp_path)


@pytest.mark.parametrize("folder", [PRIVATE, PUBLIC])
def test_the_real_schemas_apply(conn, folder):
    assert migrate(conn, folder)
    assert "emails" in tables(conn)
