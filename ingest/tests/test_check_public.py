"""scripts/check-public.py: finds private details in the files GitHub would get."""

import importlib.util
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "check-public.py"
spec = importlib.util.spec_from_file_location("check_public", SCRIPT)
check_public = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_public)

SETTINGS = {"redact": ["Jane Doe", "Jane", "Doe"], "block": ["mybank.com", "vet.com"], "ignore": ["bigdealsite.com"]}


@pytest.fixture
def find():
    rules = check_public.rules(SETTINGS, project_id="my-project-123456", public_names=["Jane Doe", "janedoe"])
    return lambda text: check_public.find(text, rules)


# The samples the check would report in this file too are written in two pieces.
@pytest.mark.parametrize("text, kind", [
    ("Hi Jane, welcome", "a name or detail from redact"),
    ("sent by news@mail.mybank.com", "a blocked or ignored sender"),
    ("BigDealSite, up to 89%", "a blocked or ignored sender"),  # the name without .com
    ("write to someone.real@" "gmail.com", "a personal email address"),
    ("ssh deploy@8.8." "4.4", "a public IP address"),
    (r"C:\Users" r"\Someone\Desktop", "a user folder"),
    ("project my-project-123456", "the Google Cloud project ID"),
])
def test_finds(find, text, kind):
    assert find(f"first line\n{text}\nlast line") == [(2, kind)]


@pytest.mark.parametrize("text", [
    "Copyright Jane Doe, https://janedoe.dev",  # the owner's public name
    "Janet's picks",  # whole words only
    "ask your vet",  # a short name is an everyday word: only vet.com counts
    "friend@gmail.com and deals@email.shop.com",  # made up, for tests
    "127.0.0.1, 10.0.0.5, 192.168.1.4 and 203.0.113.7",  # local and documentation addresses
    r"C:\Users\<you>\Desktop",
])
def test_allows(find, text):
    assert find(text) == []


def test_the_report_never_repeats_what_it_found(tmp_path, capsys):
    (tmp_path / "notes.md").write_text("ok\nHi Jane\n", encoding="utf-8")
    (tmp_path / "logo.png").write_bytes(b"\x89PNG\xff\xfe")  # not text: skipped
    rules = check_public.rules(SETTINGS)
    assert check_public.report(tmp_path, ["notes.md", "logo.png", "deleted.md"], rules) == 1
    out = capsys.readouterr().out
    assert "notes.md:2: a name or detail from redact" in out
    assert "Jane" not in out
