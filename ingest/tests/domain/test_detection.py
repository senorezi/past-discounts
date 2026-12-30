"""Discount detection on real wording from stored emails."""

from datetime import datetime, timezone

import pytest

from tracker.domain.detection import find_discounts
from tracker.domain.models import CategoryTag, Email


def email(subject="", snippet="", body="", sender="deals@example.com", html_extras=None) -> Email:
    return Email(gmail_id="m1", sender_email=sender, received_at=datetime(2026, 12, 1, tzinfo=timezone.utc),
                 subject=subject, snippet=snippet, body_text=body, html_extras=html_extras)


def only(subject, **kw):
    found = find_discounts(email(subject, **kw))
    assert len(found) == 1, found
    return found[0]


@pytest.mark.parametrize("subject, raw, value, up_to", [
    ("40% off tailored styles", "40% off", 40, False),
    ("Up to 60% off rugs", "Up to 60% off", 60, True),
    ("Extra 25% off sale", "Extra 25% off", 25, False),
    ("40-70% off designer suits", "40-70% off", 70, True),  # a range is a best case
    ("Save up to 30% today", "Save up to 30%", 30, True),
    ("Today only: 30%off", "30%off", 30, False),
])
def test_percent_off(subject, raw, value, up_to):
    d = only(subject)
    assert (d.kind, d.raw_text, d.value, d.is_up_to, d.source) == ("percent_off", raw, value, up_to, "subject")


def test_scope_sitewide_and_sale():
    assert only("30% Off Sitewide!").scope == "sitewide"
    assert only("Extra 25% off sale").scope == "sale"


def test_items_and_category_from_the_words_after():
    d = only("40% off tailored styles")
    assert (d.scope, d.items, d.categories) == ("category", "tailored styles", [CategoryTag("apparel", "phrase")])


def test_category_from_the_words_before():
    d = only("Gifts up to 60% off")
    assert (d.items, d.categories) == ("Gifts", [CategoryTag("gifts", "phrase")])


def test_sender_fallback_when_the_offer_names_nothing():
    d = only("Up to 60% off | Black Friday", sender="deals@email.brooksbrothers.com")
    assert d.scope is None
    assert d.categories == [CategoryTag("apparel", "sender")]


def test_no_sender_fallback_for_sitewide_offers():
    assert only("30% off sitewide", sender="deals@email.brooksbrothers.com").categories == []


def test_code_amount_bogo_and_free_shipping():
    found = find_discounts(email("Use code VIP30 for $25 off your order"))
    assert [(d.kind, d.raw_text) for d in found] == [("amount_off", "$25 off"), ("code", "code VIP30")]
    assert found[1].code == "VIP30"
    assert [d.kind for d in find_discounts(email("BOGO + free shipping today"))] == ["bogo", "free_shipping"]


def test_prices_that_are_not_discounts_are_missed():
    assert find_discounts(email("Fly from $38")) == []


def test_sources_in_order_and_duplicates_kept_once():
    found = find_discounts(email("30% off tees", body="Shop now: 30% off tees, shorts & more"))
    assert [(d.raw_text, d.source) for d in found] == [("30% off", "subject")]


def test_preview_text_and_image_alt_text():
    found = find_discounts(email("Last chance", snippet="Plus, extra 25% off sale, 15-30% off beauty"))
    assert [(d.raw_text, d.source, d.scope) for d in found] == [
        ("extra 25% off", "snippet", "sale"), ("15-30% off", "snippet", "category")]

    d = only("Hello", html_extras='{"alt": ["40% off tailored styles"]}')
    assert (d.source, d.items) == ("alt", "tailored styles")


def test_links_between_an_offer_and_what_its_for():
    d = only("Hello", body="40-60% off (https://example.com/a?b=1) \n Shoes from Steve Madden & more")
    assert (d.items, d.categories) == ("Shoes", [CategoryTag("shoes", "phrase")])
    assert only("Hello", body="50% off\n<https://example.com/sale>\nRugs").items == "Rugs"


def test_later_copy_names_what_the_first_did_not():
    d = only("Ends tonight: 80% off!", body="Shop now 80% off artificial trees")
    assert (d.source, d.items) == ("subject", "artificial trees")


def test_a_number_inside_another_is_not_a_repeat():
    found = find_discounts(email("25% off rugs", body="5% off gift cards"))
    assert [(d.raw_text, d.items) for d in found] == [("25% off", "rugs"), ("5% off", "gift cards")]


def test_conditions_come_from_the_first_mention_and_codes_from_any():
    found = find_discounts(email("30% off rugs", body="Take 30% off with code RUGS30"))
    assert found[0].conditions == ["code"]
    # The footer's sign-up offer has the same number as the email's own.
    found = find_discounts(email("25% off shoes", body="Sign up for texts, get 25% off"))
    assert found[0].conditions == []
    assert only("New today", body="Sign up for texts, get 25% off").conditions == ["sign_up"]


def test_the_same_percentage_on_two_things_is_two_offers():
    found = find_discounts(email("After Christmas", body=(
        "80% off artificial trees\nAssorted trees with lights\n80% off\nHoliday Lane ornaments & decor.\n"
        "80% off artificial tree\n80% off\nSee all")))
    assert [(d.raw_text, d.items) for d in found] == [
        ("80% off", "artificial trees"), ("80% off", "Holiday Lane ornaments & decor")]


def test_the_same_percentage_on_part_of_a_sitewide_offer_is_a_repeat():
    found = find_discounts(email("30% off sitewide", body="30% off sweaters\n30% off boots"))
    assert [(d.scope, d.items) for d in found] == [("sitewide", None)]


def test_later_copy_fills_in_a_missing_scope():
    # The subject says nothing about scope; the body says sitewide.
    d = only("Ends tonight: 30% off!", body="Take 30% off sitewide")
    assert (d.source, d.scope) == ("subject", "sitewide")
