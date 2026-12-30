import pytest

from tracker.domain.company import company_id, display_name


def test_company_id_is_the_sender_domain():
    assert company_id("deals@email.brooksbrothers.com") == "brooksbrothers.com"
    assert company_id("x@mail.argos.co.uk") == "argos.co.uk"


@pytest.mark.parametrize("sender, store", [
    # A person writing for the store
    ("Emily from Fever", "Fever"),
    ("Tim at Roame", "Roame"),
    ("Natalie @ SeatGeek", "SeatGeek"),
    ("Martin @ StrapsCo", "StrapsCo"),
    ("Ken & Pei from Delugs", "Delugs"),
    ("Alexandre - CEO of ZEALANDE", "ZEALANDE"),
    # An event or sale before or after the store
    ("Black Friday at Sur La Table", "Sur La Table"),
    ("Cyber Monday at Sur La Table", "Sur La Table"),
    ("Spring Sale from Victoria’s Secret", "Victoria’s Secret"),
    ("West Elm Sale", "West Elm"),
    ("Crate & Barrel SALE", "Crate & Barrel"),
    ("Pottery Barn Kids Sale", "Pottery Barn Kids"),
    ("Gap Cyber Monday", "Gap"),
    ("Sephora Savings Event", "Sephora"),
    ("Pottery Barn Teen New Arrivals", "Pottery Barn Teen"),
    ("DOWNTOWN COMEDY PRE CYBER MONDAY", "DOWNTOWN COMEDY"),
    ("CITY COMEDY BLACK FRIDAY", "CITY COMEDY"),
    # Teams and legal suffixes
    ("Team Delugs", "Delugs"),
    ("The Delugs Team", "Delugs"),
    ("QVO Tactical, LLC", "QVO Tactical"),
])
def test_display_name_drops_people_events_and_suffixes(sender, store):
    assert display_name(sender) == store


@pytest.mark.parametrize("sender", [
    "Bed Bath & Beyond", "Los Poblanos Historic Inn & Organic Farm", "Hertz Car Sales", "PINK", "END.",
    "Macy's", "Candlelight by Fever", "West Elm Stores",
])
def test_display_name_leaves_store_names_alone(sender):
    assert display_name(sender) == sender


def test_display_name_keeps_a_name_the_rules_would_empty():
    assert display_name("Early Black Friday") == "Early Black Friday"
    assert display_name("Sale") == "Sale"
    assert display_name("  ") == ""
