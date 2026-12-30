import pytest

from tracker.domain.redaction import MASK, Redactor, find_leaks, looks_personal

TERMS = ["Jane Q Doe", "Jane Doe", "Jane", "Doe", "Janie", "Wendy"]
KEEP = ["Wendy's", "Wendy Bellissimo"]


@pytest.fixture
def r():
    return Redactor(TERMS, KEEP)


@pytest.mark.parametrize("text, expected", [
    ("Jane, take 30% off", "Take 30% off"),
    ("JANE, CYBER MONDAY IS HERE!", "CYBER MONDAY IS HERE!"),
    ("Jane Q Doe: your account summary", "Your account summary"),
    ("We saved this offer for you, Jane Doe!", "We saved this offer for you"),
    ("Hi Janie, 20% off today", "20% off today"),
    ("Dear Ms. Doe, the sale is on", "The sale is on"),
    ("Find new ways to save, Jane", "Find new ways to save"),
    ("Want to brighten Janie's day?", "Want to brighten day?"),
    ("40% off Wendy's frosties", "40% off Wendy's frosties"),  # brand kept
    ("Wendy, 40% off Wendy Bellissimo bedding", "40% off Wendy Bellissimo bedding"),
    ("Janet's picks: 20% off", "Janet's picks: 20% off"),  # whole words only
])
def test_names(r, text, expected):
    assert r.redact(text) == expected


@pytest.mark.parametrize("text, expected", [
    ("Member number: 12345678", f"Member number: {MASK}"),
    ("Jane Doe #12345678 [Gold]", f"{MASK} [Gold]"),
    ("Card 4111 1111 1111 1111 saved", f"Card {MASK} saved"),
    ("Credit Card Number XXXX-1234", f"Credit Card Number {MASK}"),
    ("card ending in 4242", f"card ending in {MASK}"),
    ("Save $1,299.99 on 2026-12-04, call 1 (877) 202-4342", "Save $1,299.99 on 2026-12-04, call 1 (877) 202-4342"),
    ("Product L49743227 is 20% off", "Product L49743227 is 20% off"),  # part of a code, not a number
])
def test_numbers(r, text, expected):
    assert r.redact(text) == expected


def test_email_addresses(r):
    assert r.redact("You are subscribed as jane.doe+x@gmail.com Unsubscribe") == "You are subscribed as Unsubscribe"


def test_excerpt_pieces_keep_their_edges(r):
    assert r.redact(" off, Jane. Shop now", whole=False) == " off. Shop now"


def test_unchanged_text_is_returned_as_is_and_not_counted(r):
    text = "  30% off  everything "
    assert r.redact(text) is text
    assert r.examples == []
    assert r.redact(None) is None


def test_counts_and_examples(r):
    r.redact("Jane, member 12345678")
    assert r.counts["name"] == 1 and r.counts["long number"] == 1
    assert r.examples == [("Jane, member 12345678", f"Member {MASK}")]


def test_without_terms_only_numbers_and_addresses_are_removed():
    assert Redactor([]).redact("Jane, write to a@b.com") == "Jane, write to"


def test_looks_personal():
    assert looks_personal("intended for: Name: Jane Address: 1 Main St")
    assert looks_personal("Payment Method Visa Credit Card Number XXXX-1234")
    assert not looks_personal("Get 30% off when you open a Sephora credit card")


def test_find_leaks():
    assert find_leaks("Hi Jane, 12345678, a@b.com", ["Jane"]) == ["a@b.com", "12345678", "Jane"]
    assert find_leaks("Wendy's Product L49743227", ["Wendy"], keep=["Wendy's"]) == []
