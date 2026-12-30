from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from tests.application.fakes import make_email
from tracker.domain.detection import find_discounts
from tracker.domain.models import CategoryTag
from tracker.domain.publishing import (
    BLOCKED, IGNORED, NOT_PROMOTION, ONLY_CODES, PERSONAL, PublishRules, build_snapshot, week_of,
)
from tracker.domain.redaction import Redactor

NY = ZoneInfo("America/New_York")


def item(gmail_id, subject, sender="deals@email.shop.com", promo=True, body="", **kw):
    email = make_email(gmail_id, subject, sender_email=sender, is_promotion=promo, body_text=body,
                       sender_name=kw.pop("name", "Shop"), **kw)
    return email, find_discounts(email)


def build(items, rules=PublishRules(min_emails=1), terms=()):
    return build_snapshot(items, rules, Redactor(terms), NY, "America/New_York")


def test_week_starts_on_monday():
    assert week_of(date(2026, 12, 6)) == date(2026, 11, 30)  # Sunday
    assert week_of(date(2026, 11, 30)) == date(2026, 11, 30)


def test_dates_are_in_the_site_time_zone():
    # 03:00 UTC on Monday Nov 30 is still Sunday Nov 29 in New York.
    snap = build([item("a", "30% off", received_at=datetime(2026, 11, 30, 3, tzinfo=timezone.utc))])
    e = snap.emails[0]
    assert (e.local_date, e.week) == (date(2026, 11, 29), date(2026, 11, 23))


def test_exclusions():
    rules = PublishRules(block=frozenset({"bank.com"}), allow=frozenset({"airline.com"}), min_emails=1)
    snap = build([
        item("a", "30% off", sender="news@bank.com"),
        item("b", "30% off", sender="friend@gmail.com"),
        item("c", "A job offer: 30% off", promo=False),
        item("d", "Fares 30% off", sender="deals@airline.com", promo=False),  # allowed
        item("e", "Use code SAVE20 now"),
        item("f", "30% off"),
    ], rules)
    assert snap.excluded_emails == {BLOCKED: 1, PERSONAL: 1, NOT_PROMOTION: 1, ONLY_CODES: 1}
    assert sorted(c.id for c in snap.companies) == ["airline.com", "shop.com"]


def test_ignored_senders_are_never_published():
    rules = PublishRules(ignore=frozenset({"dealsite.com"}), min_emails=1)
    snap = build([item("a", "89% off", sender="noreply@r.dealsite.com"), item("b", "30% off")], rules)
    assert snap.excluded_emails == {IGNORED: 1}
    assert [c.id for c in snap.companies] == ["shop.com"]


def test_a_label_that_is_only_a_name_is_left_out():
    snap = build([item("a", "30% off", body="Take 30% off\nJane Doe")], terms=["Jane Doe"])
    assert snap.emails[0].deals[0].items is None


def test_each_offer_gets_its_own_sentence():
    snap = build([item("a", "Sale", body="80% off artificial trees. New in: 80% off Holiday ornaments.")])
    assert [(d.items, d.context.before, d.context.after) for d in snap.emails[0].deals] == [
        ("artificial trees", "", " artificial trees."), ("Holiday ornaments", "New in: ", " Holiday ornaments.")]


def test_companies_need_enough_emails():
    snap = build([item(str(i), "30% off") for i in range(2)] + [item("x", "30% off", sender="a@rare.com")],
                 PublishRules(min_emails=2))
    assert [(c.id, c.emails) for c in snap.companies] == [("shop.com", 2)]
    assert snap.excluded_companies["company has fewer than 2 published emails"] == {"rare.com": 1}


def test_public_fields_are_redacted_and_codes_left_out():
    snap = build([item("a", "Jane, 40% off tailored styles with code SAVE40",
                       body="Hi Jane, 40% off tailored styles. Member 12345678.")], terms=["Jane"])
    e = snap.emails[0]
    assert e.subject == "40% off tailored styles with code SAVE40"
    assert [d.kind for d in e.deals] == ["percent_off"]
    deal = e.deals[0]
    assert deal.in_subject and deal.items == "tailored styles"
    assert deal.categories == [CategoryTag("apparel", "phrase")]
    assert (deal.context.before, deal.context.match, deal.context.after) == ("", "40% off", " tailored styles.")


def test_excerpts_that_read_like_a_form_are_left_out():
    snap = build([item("a", "$200 off windows", body="$200 off intended for: Name: Jane Address: 1 Main St")])
    assert snap.emails[0].deals[0].context is None
    assert len(snap.personal_excerpts) == 1


def test_company_name_is_the_most_used_display_name():
    snap = build([item("a", "30% off", name="Shop"), item("b", "30% off", name="Shop Sale"),
                  item("c", "30% off", name="Shop")])
    assert snap.companies[0].name == "Shop"


def test_company_name_counts_cleaned_names_together():
    # "Sephora Insider" is the most used raw name, but cleaned, "Sephora" wins 3 to 2.
    snap = build([item("a", "30% off", name="Sephora Insider"), item("b", "30% off", name="Sephora Insider"),
                  item("c", "30% off", name="Sephora Sale"), item("d", "30% off", name="Sephora Cyber Week"),
                  item("e", "30% off", name="Sephora")])
    assert snap.companies[0].name == "Sephora"


def test_company_name_drops_the_person_writing():
    snap = build([item("a", "30% off", name="Emily from Fever"), item("b", "30% off", name="Emily from Fever")])
    assert snap.companies[0].name == "Fever"
