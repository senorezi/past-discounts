"""Reading publish.toml: the private settings for what the website may show.

    # Names, and any other text, to remove from public text.
    redact = ["Jane Doe", "Jane", "Doe"]
    # Phrases never redacted, for names that are also brands.
    keep = ["Doe's Bakery"]
    # Senders (company domains) never published.
    block = ["mybank.com"]
    # Senders (company domains) never stored: new emails are skipped, and
    # `tracker forget` deletes stored ones. Never published either.
    ignore = ["dealsite.com"]
    # Senders published even when their emails aren't in Promotions.
    allow = []
    # Companies need at least this many published emails to be shown (default 3).
    min_emails = 3

The file is required: publishing without it could put names on the site.
See ingest/publish.example.toml.
"""

import tomllib
from dataclasses import dataclass
from pathlib import Path

from tracker.domain.publishing import MIN_EMAILS, PublishRules


class PublishConfigError(Exception):
    """publish.toml is missing or wrong. The message says what to do."""


@dataclass(frozen=True)
class PublishConfig:
    redact: list[str]
    keep: list[str]
    rules: PublishRules


def load_publish_config(path: Path) -> PublishConfig:
    if not path.exists():
        raise PublishConfigError(
            f"Missing {path}. Copy ingest/publish.example.toml there and list the names to remove "
            "from public text. It's required so nothing is published without redaction."
        )
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except tomllib.TOMLDecodeError as err:
        raise PublishConfigError(f"{path} isn't valid TOML: {err}") from err

    def strings(key: str) -> list[str]:
        value = data.get(key, [])
        if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
            raise PublishConfigError(f"In {path}, {key} must be a list of strings.")
        return value

    unknown = set(data) - {"redact", "keep", "block", "allow", "ignore", "min_emails"}
    if unknown:
        raise PublishConfigError(f"In {path}, unknown setting(s): {', '.join(sorted(unknown))}.")
    min_emails = data.get("min_emails", MIN_EMAILS)
    if not isinstance(min_emails, int) or min_emails < 1:
        raise PublishConfigError(f"In {path}, min_emails must be a whole number of at least 1.")

    return PublishConfig(
        redact=strings("redact"),
        keep=strings("keep"),
        rules=PublishRules(
            block=frozenset(d.lower() for d in strings("block")),
            allow=frozenset(d.lower() for d in strings("allow")),
            min_emails=min_emails,
            ignore=frozenset(d.lower() for d in strings("ignore")),
        ),
    )


def load_ignore(path: Path) -> frozenset[str]:
    """The senders never to store. Empty without publish.toml, so fetching works without it."""
    if not path.exists():
        return frozenset()
    return load_publish_config(path).rules.ignore
