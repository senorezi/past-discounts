"""Conditions on discounts, on real wording from stored emails."""

import re

import pytest

from tracker.domain.conditions import CONDITIONS, combine, conditions_at


def at(text: str) -> list[str]:
    """The conditions of the discount written in [brackets]."""
    m = re.search(r"\[(.+?)\]", text)
    plain = text[:m.start()] + m.group(1) + text[m.end():]
    return conditions_at(plain, m.start(), m.start() + len(m.group(1)))


@pytest.mark.parametrize("text, expected", [
    ("[30% off] with code VIP30", ["code"]),
    ("Use code CYBER to take [an extra 25% off] best-sellers", ["code"]),
    ("[20% off] USE CODE: SUMMER20", ["code"]),
    ("GET [30% OFF] when approved for the World Market Credit Card.* Plus, earn 10% back", ["store_card"]),
    ("Plus, [extra 20% off] with a J.Crew Credit Card", ["store_card"]),
    ("Cardmembers [save 15%] on eligible flights", ["store_card"]),
    ("Sign up for texts, get [25% off] Sign Up", ["sign_up"]),
    ("Get [30% Off] instantly when you sign up for texts.", ["sign_up"]),
    ("[15% Off] Your First Purchase!", ["first_order"]),
    ("[30% OFF] your first AutoShip of select products", ["first_order"]),
    ("Members [save 25%]+ on select packages", ["members"]),
    ("[30% Off] for members today only", ["members"]),
    ("Plus, app-exclusive [extra 15% off].", ["app"]),
    ("[20% off] select styles, only in the J.Crew app", ["app"]),
    ("BUY 1, GET 1\n[50% OFF] REG.", ["bogo"]),
    ("BOGO [60% Off] Everything", ["bogo"]),
    ("Pick 3 Attractions: [Save 30%] Pick 4+ Attractions: Save 40%", ["multi_buy"]),
    ("[30% off] kids' styles when you buy 3+", ["multi_buy"]),
    ("Buy Any 3 Tshirts and get [20% OFF] Buy Any 6", ["multi_buy"]),
    ("[Save 30%] when you spend $200+", ["min_spend"]),
    ("Enjoy [20% off] your $250+ purchase", ["min_spend"]),
])
def test_conditions(text, expected):
    assert at(text) == expected


@pytest.mark.parametrize("text", [
    "[40% off] sweaters",
    "[30% off] site wide applies in cart, no code needed.",
    "[Up to 60% off] new outfits Free shipping on $35+ for Encore Cardmembers",
    "[50% off] everything. Free shipping with code SHIP",
    "[40% off] sale styles Plus, extra 10% off with code TREAT",
    "Now [25% off] almost everything* Download the app",
    "Shirts now $20 [40% off]",
])
def test_conditions_of_something_else_are_left_out(text):
    assert at(text) == []


def test_combine():
    assert combine([[], ["code"]]) == ["code"]  # subjects rarely mention the code
    assert combine([["members"], []]) == ["members"]
    assert combine([[], ["members"]]) == []
    assert combine([["sign_up"], []]) == []  # the footer's offer, not the email's
    assert combine([["min_spend", "code"]]) == ["code", "min_spend"]
    assert set(CONDITIONS) >= {"code", "min_spend"}
