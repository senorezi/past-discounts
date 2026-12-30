import pytest

from tracker.domain.classification import categories_in, clean_items, describe, phrase_after, sender_category


def test_categories_in_a_phrase():
    assert categories_in("tees, shorts & more") == ["apparel"]
    assert categories_in("patio furniture") == ["home"]
    assert categories_in("") == []


def test_phrase_after_drops_filler_and_stops_at_stop_words():
    text = "40% off almost all tailored styles, ends tonight"
    full, items = phrase_after(text, len("40% off"))
    assert full == "almost all tailored styles"
    assert items == "tailored styles"


@pytest.mark.parametrize("phrase, items", [
    ("men’s designer suits, blazers & dress pants", "men’s designer suits, blazers & dress pants"),
    ("shirts you’ll wear on repeat", "shirts"),
    ("on must-have Dress Shirts", "must-have Dress Shirts"),  # not cut inside a hyphenated word
    ("the SPRING IN-STOCK EVENT", "SPRING IN-STOCK EVENT"),
    ("car rentals2", "car rentals"),
    ("Single Item Coupon may only be used once", "Single Item"),
    ("favorites, and everything", "favorites"),
    ("summer styles", "summer styles"),
])
def test_items_are_a_short_name(phrase, items):
    assert clean_items(phrase) == items


@pytest.mark.parametrize("phrase", [
    "order applied at checkout", "your entire purchase", "sitewide and up to", "sale styles", "purchase of US",
    "everything A&F", "summer", "the best", "FREE SHIPPING ON ORDERS", "Save on select Surface accessories",
    "Outdoor Rugs Rug Pads Rug Doorbuster Deals", "",
])
def test_items_are_left_out_when_nothing_is_named(phrase):
    assert clean_items(phrase) is None


def test_long_lists_end_at_a_whole_part():
    items = clean_items("custom cards, photo gifts, wrapping paper, banners, posters and much larger things")
    assert items == "custom cards, photo gifts, wrapping paper, banners"


def test_the_words_before_are_not_used_when_the_words_after_say_sitewide():
    text = "Shop Rugs 30% off sitewide"
    d = describe(text, len("Shop Rugs "), len("Shop Rugs 30% off"))
    assert (d.scope, d.items) == ("sitewide", None)


def test_words_before_keep_their_full_name():
    text = "Shop Living Room Seating - Up to 50% off"
    assert describe(text, text.index("Up to"), len(text)).items == "Living Room Seating"
    text = "Save on Rugs - Up to 70% off"
    assert describe(text, text.index("Up to"), len(text)).items == "Rugs"


def test_describe_select_scope():
    text = "30% off select styles"
    assert describe(text, 0, len("30% off")).scope == "select"


def test_sender_category_uses_the_last_two_domain_parts():
    assert sender_category("hello@email.westelm.com") == "home"
    assert sender_category("hello@macys.com") is None  # department stores aren't listed
