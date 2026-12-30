"""Settings, read from environment variables.

| Variable | Default |
|---|---|
| TRACKER_HOME | the current folder |
| TRACKER_PRIVATE_DATABASE_URL | none: the private database, such as postgresql:///discounts_private |
| TRACKER_PUBLIC_DATABASE_URL | none: the public database, such as postgresql:///discounts_public |
| TRACKER_PUBLISH_CONFIG | TRACKER_HOME/publish.toml (private: names to redact, blocked senders) |
| GMAIL_CREDENTIALS_FILE | TRACKER_HOME/credentials.json |
| GMAIL_TOKEN_FILE | TRACKER_HOME/token.json |
| SITE_TIMEZONE | America/New_York (weeks on the website are grouped in this time zone) |

The two database addresses have no default. A command that opens a database whose address
isn't set stops and says so.

TRACKER_HOME/ingest/.env is read too, if it's there; the environment wins over it. On the PC
it holds the two addresses, and `tracker` runs from the project folder, which holds the other
files. On the server each is set to its own path.
"""

import os
from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from pathlib import Path

import psycopg
from psycopg.conninfo import conninfo_to_dict

from tracker.infrastructure.postgres import database_name, is_address

DEFAULT_TIMEZONE = "America/New_York"


class SettingsError(Exception):
    pass


def read_env_file(path: Path) -> dict[str, str]:
    """NAME=value lines; blank lines and # comments are skipped. No file: no settings."""
    if not path.exists():
        return {}
    lines = (line.strip() for line in path.read_text(encoding="utf-8").splitlines())
    pairs = (line.split("=", 1) for line in lines if "=" in line and not line.startswith("#"))
    return {name.strip(): value.strip() for name, value in pairs}


def _address(name: str, value: str) -> str:
    """The address, checked. Errors never repeat it: it can hold a password."""
    try:
        parts = conninfo_to_dict(value) if is_address(value) else None
        # An unescaped @ or / in the password ends up in the host or port, which errors later quote.
        if parts and "@" not in parts.get("host", "") and str(parts.get("port", "0")).isdigit():
            return value
    except psycopg.ProgrammingError:
        pass
    raise SettingsError(f"{name} isn't a Postgres address, such as postgresql:///discounts_private "
                        "(in a password, write @ as %40, : as %3A and / as %2F).")


def _required(name: str, address: str | None) -> str:
    if address is None:
        raise SettingsError(f"{name} isn't set: the Postgres address of that database "
                            "(on the PC, in ingest/.env; see ingest/.env.example).")
    return address


@dataclass(frozen=True)
class Settings:
    # Postgres addresses. Kept out of repr: an address can hold a password.
    private_url: str | None = field(repr=False)
    public_url: str | None = field(repr=False)
    publish_config: Path
    credentials_file: Path
    token_file: Path
    site_timezone: str = DEFAULT_TIMEZONE

    @classmethod
    def from_env(cls, env: Mapping[str, str] = os.environ) -> "Settings":
        home = Path(env.get("TRACKER_HOME") or Path.cwd())
        env = {**read_env_file(home / "ingest" / ".env"), **env}

        def path(name: str, default: str) -> Path:
            return Path(env[name]) if env.get(name) else home / default

        def database(name: str) -> str | None:
            return _address(name, env[name]) if env.get(name) else None

        return cls(
            private_url=database("TRACKER_PRIVATE_DATABASE_URL"),
            public_url=database("TRACKER_PUBLIC_DATABASE_URL"),
            publish_config=path("TRACKER_PUBLISH_CONFIG", "publish.toml"),
            credentials_file=path("GMAIL_CREDENTIALS_FILE", "credentials.json"),
            token_file=path("GMAIL_TOKEN_FILE", "token.json"),
            site_timezone=env.get("SITE_TIMEZONE") or DEFAULT_TIMEZONE,
        )

    def with_private(self, address: str) -> "Settings":
        """The same settings with another private database (--db)."""
        return replace(self, private_url=_address("--db", address))

    @property
    def private(self) -> str:
        return _required("TRACKER_PRIVATE_DATABASE_URL", self.private_url)

    @property
    def public(self) -> str:
        return _required("TRACKER_PUBLIC_DATABASE_URL", self.public_url)

    @property
    def private_name(self) -> str:
        return database_name(self.private)

    @property
    def public_name(self) -> str:
        return database_name(self.public)
