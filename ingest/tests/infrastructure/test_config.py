from dataclasses import replace
from pathlib import Path

import psycopg
import pytest

from tracker.bootstrap import Container
from tracker.infrastructure.config import Settings, SettingsError

URL = "postgresql://tracker:s3cret@localhost:5432/discounts_private"


def test_finds_the_other_files_in_the_home_folder_by_default(tmp_path):
    s = Settings.from_env({"TRACKER_HOME": str(tmp_path), "GMAIL_TOKEN_FILE": "/etc/token.json"})
    assert (s.publish_config, s.credentials_file) == (tmp_path / "publish.toml", tmp_path / "credentials.json")
    assert s.token_file == Path("/etc/token.json")


@pytest.mark.parametrize("env", [{}, {"TRACKER_PRIVATE_DATABASE_URL": "", "TRACKER_PUBLIC_DATABASE_URL": ""}])
def test_a_missing_address_is_reported_when_that_database_is_needed(tmp_path, env):
    # Not before: `tracker auth` needs no database.
    s = Settings.from_env({"TRACKER_HOME": str(tmp_path), **env})
    with pytest.raises(SettingsError, match="TRACKER_PRIVATE_DATABASE_URL isn't set"):
        s.private
    with pytest.raises(SettingsError, match="TRACKER_PUBLIC_DATABASE_URL isn't set"):
        s.public


def test_migrate_needs_both_addresses_and_changes_nothing_without_them(tmp_path, empty_url):
    settings = replace(Settings.from_env({"TRACKER_HOME": str(tmp_path)}), private_url=empty_url)
    with pytest.raises(SettingsError, match="TRACKER_PUBLIC_DATABASE_URL"):
        Container(settings).migrate()
    with psycopg.connect(empty_url) as conn:
        assert conn.execute("SELECT count(*) FROM pg_tables WHERE schemaname = 'public'").fetchone() == (0,)


def test_reads_ingest_env_and_the_environment_wins(tmp_path):
    (tmp_path / "ingest").mkdir()
    (tmp_path / "ingest" / ".env").write_text(
        f"# comment\n\nTRACKER_PRIVATE_DATABASE_URL={URL}\nTRACKER_PUBLIC_DATABASE_URL = postgresql:///from_file\n",
        encoding="utf-8")
    s = Settings.from_env({"TRACKER_HOME": str(tmp_path), "TRACKER_PUBLIC_DATABASE_URL": "postgresql:///from_env"})
    assert (s.private, s.public) == (URL, "postgresql:///from_env")


def test_names_never_include_the_password(tmp_path):
    s = Settings.from_env({"TRACKER_HOME": str(tmp_path), "TRACKER_PRIVATE_DATABASE_URL": URL,
                           "TRACKER_PUBLIC_DATABASE_URL": "postgresql:///discounts_public"})
    assert (s.private_name, s.public_name) == ("discounts_private", "discounts_public")
    assert "s3cret" not in repr(s)


@pytest.mark.parametrize("value", [
    "localhost:s3cret/discounts",
    "postgresql://tracker:s3cret@localhost:port/x",
    "postgresql://tracker:a@s3cret@localhost/x",  # an unescaped @ or / in the password
    "postgresql://tracker:s3cret/b@localhost/x",
])
def test_a_mistyped_address_is_refused_without_repeating_it(tmp_path, value):
    with pytest.raises(SettingsError, match="TRACKER_PRIVATE_DATABASE_URL") as error:
        Settings.from_env({"TRACKER_HOME": str(tmp_path), "TRACKER_PRIVATE_DATABASE_URL": value})
    assert "s3cret" not in str(error.value)


def test_db_option_takes_an_address(tmp_path):
    s = Settings.from_env({"TRACKER_HOME": str(tmp_path), "TRACKER_PRIVATE_DATABASE_URL": URL})
    assert s.with_private("postgresql:///scratch").private == "postgresql:///scratch"
    for mistake in ("copy.db", "postgresql://tracker@localhost:port/x"):
        with pytest.raises(SettingsError, match="--db"):
            s.with_private(mistake)


def test_the_example_settings_hold_no_password():
    # .env.example is committed; ingest/.env, with the real password, isn't.
    example = Path(__file__).resolve().parents[2] / ".env.example"
    addresses = [line for line in example.read_text(encoding="utf-8").splitlines() if "postgresql://" in line]
    assert addresses and all("://tracker:<password>@" in line for line in addresses)
