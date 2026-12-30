#!/usr/bin/env python3
"""Looks for private details in the files GitHub would get. Run it before every push.

    .venv\\Scripts\\python scripts\\check-public.py

Searches the files Git tracks, and new ones it doesn't ignore, for what publish.toml
keeps private, personal email addresses, public IP addresses, user folders and the
Google Cloud project ID. It prints the file, the line and the kind of detail, never
the detail itself. It exits with 1 when it finds something and 2 when it can't check.

It only finds what it's told to look for, so it doesn't replace reading a new file.
It doesn't read old commits.
"""

import ipaddress
import json
import re
import subprocess
import sys
import tomllib
from collections.abc import Iterable, Mapping
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# The owner's name as the sites show it. Nothing else from publish.toml may be listed here.
PUBLIC_NAMES = ["Carl Castillo", "carlcastillo", "carl-castillo-portfolio"]
# Made up, for tests.
FAKE_EMAILS = {"friend@gmail.com", "jane.doe+x@gmail.com"}
# Shorter sender names are everyday words, so only the whole domain counts for them.
MIN_NAME = 7

_EMAIL = re.compile(r"[\w.+-]+@(?:gmail|googlemail|outlook|hotmail|live|yahoo|icloud|me|aol|proton|protonmail)\.\w+", re.I)
_IP = re.compile(r"(?<![\w.-])(?:\d{1,3}\.){3}\d{1,3}(?![\w-]|\.\d)")
_USER_FOLDER = re.compile(r"[A-Z]:[\\/]+Users[\\/]+(?!<|Public\b)\w", re.I)

Rules = list[tuple[str, re.Pattern]]


def _any_of(words: Iterable[str]) -> re.Pattern:
    longest_first = sorted(set(words), key=len, reverse=True)
    return re.compile(rf"(?<![A-Za-z0-9])(?:{'|'.join(map(re.escape, longest_first))})(?![A-Za-z0-9])", re.I)


def rules(settings: Mapping, project_id: str | None = None, public_names: Iterable[str] = ()) -> Rules:
    """What to look for: (kind, pattern). The first one only marks text that's fine."""
    found: Rules = []
    if names := list(public_names):
        found.append(("", _any_of(names)))
    if terms := settings.get("redact"):
        found.append(("a name or detail from redact", _any_of(terms)))
    senders = [*settings.get("block", ()), *settings.get("ignore", ())]
    if senders:
        names = [name for name in (domain.split(".")[0] for domain in senders) if len(name) >= MIN_NAME]
        found.append(("a blocked or ignored sender", _any_of(senders + names)))
    if project_id:
        found.append(("the Google Cloud project ID", _any_of([project_id])))
    return found


def _has_public_ip(line: str) -> bool:
    for m in _IP.finditer(line):
        try:
            if ipaddress.ip_address(m.group()).is_global:
                return True
        except ValueError:  # 999.1.1.1, or a version number like 01.2.3.4
            pass
    return False


def find(text: str, checks: Rules) -> list[tuple[int, str]]:
    """(line number, kind) for each private detail."""
    found = []
    for number, line in enumerate(text.splitlines(), 1):
        if any(m.group().lower() not in FAKE_EMAILS for m in _EMAIL.finditer(line)):
            found.append((number, "a personal email address"))
        if _has_public_ip(line):
            found.append((number, "a public IP address"))
        if _USER_FOLDER.search(line):
            found.append((number, "a user folder"))
        for kind, pattern in checks:
            if not kind:
                line = pattern.sub(" ", line)
            elif pattern.search(line):
                found.append((number, kind))
    return found


def report(root: Path, files: Iterable[str], checks: Rules) -> int:
    """Prints where the private details are, and returns how many lines have one."""
    count = 0
    for name in files:
        try:
            text = (root / name).read_text(encoding="utf-8")
        except (FileNotFoundError, IsADirectoryError, UnicodeDecodeError):
            continue  # deleted but not committed yet, or not text
        for number, kind in find(text, checks):
            print(f"{name}:{number}: {kind}")
            count += 1
    return count


def _project_id() -> str | None:
    try:
        client = json.loads((ROOT / "credentials.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    return next(iter(client.values())).get("project_id")


def main() -> int:
    try:
        settings = tomllib.loads((ROOT / "publish.toml").read_text(encoding="utf-8"))
    except FileNotFoundError:
        print("Can't check: publish.toml, which lists what's private, isn't here.", file=sys.stderr)
        return 2
    listed = subprocess.run(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
                            cwd=ROOT, capture_output=True, check=True).stdout.decode("utf-8")
    files = sorted({name for name in listed.split("\0") if name})
    count = report(ROOT, files, rules(settings, _project_id(), PUBLIC_NAMES))
    print(f"{count} private details in {len(files)} files." if count else f"Nothing private found in {len(files)} files.")
    return 1 if count else 0


if __name__ == "__main__":
    sys.exit(main())
