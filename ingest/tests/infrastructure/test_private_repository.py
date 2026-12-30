"""What EmailRepository promises."""

from datetime import datetime, timedelta, timezone

from tests.application.fakes import make_email
from tracker.application.ports import EmailUpdate, Totals
from tracker.domain.detection import find_discounts
from tracker.domain.models import CategoryTag, Discount

RECEIVED = datetime(2026, 12, 3, 17, 6, tzinfo=timezone.utc)


def test_an_empty_database(private_db):
    repo = private_db.open()
    assert repo.newest_received_at() is None and repo.oldest_received_at() is None
    assert repo.totals() == Totals(emails=0, emails_with_discounts=0, discounts=0)
    assert repo.all_emails() == [] and list(repo.emails_with_discounts()) == []
    assert repo.delete([]) == 0


def test_save_and_read_back(private_db):
    repo = private_db.open()
    email = make_email("g1", "40% off tailored styles 🎄", received_at=RECEIVED, is_promotion=True,
                       sender_email="deals@email.brooksbrothers.com", sender_name="Brooks Brothers",
                       snippet="Hi", body_text="Body\nmore", html_extras='{"alt": ["a\\u0000b"]}')
    email_id = repo.save(email, find_discounts(email))

    assert repo.has("g1") and not repo.has("g2")
    assert repo.newest_received_at() == RECEIVED == repo.oldest_received_at()
    assert repo.all_emails()[0].email == email
    assert repo.totals() == Totals(emails=1, emails_with_discounts=1, discounts=1)
    assert private_db.rows("SELECT category, method FROM discount_categories") == [("apparel", "phrase")]


def test_saving_an_email_again_changes_nothing(private_db):
    repo = private_db.open()
    email = make_email("g1", "40% off tailored styles", received_at=RECEIVED)
    email_id = repo.save(email, find_discounts(email))
    assert repo.save(make_email("g1", "Another subject"), find_discounts(email)) == email_id
    assert repo.all_emails()[0].email == email
    assert repo.totals() == Totals(emails=1, emails_with_discounts=1, discounts=1)


def test_every_field_of_a_discount_is_kept(private_db):
    repo = private_db.open()
    stored = Discount(kind="percent_off", raw_text="up to 12.5% off", value=12.5, is_up_to=True, code="VIP",
                      source="subject", scope="category", items="rugs",
                      categories=[CategoryTag("home", "phrase"), CategoryTag("apparel", "sender")],
                      conditions=["code", "min_spend"])
    bare = Discount(kind="free_shipping", raw_text="free shipping")
    repo.save(make_email("g1"), [stored, bare])
    [(_, found)] = repo.emails_with_discounts()
    assert found == [stored, bare]


def test_times_are_kept_to_the_second(private_db):
    # The next run asks Gmail for what came after the newest stored email.
    repo = private_db.open()
    eastern = timezone(timedelta(hours=-5))
    repo.save(make_email("g1", received_at=datetime(2026, 12, 3, 12, 6, 7, 890_000, tzinfo=eastern)), [])
    assert repo.newest_received_at() == datetime(2026, 12, 3, 17, 6, 7, tzinfo=timezone.utc)


def test_apply_updates_in_batches(private_db):
    repo = private_db.open(batch_size=2)
    ids = [repo.save(make_email(f"g{i}", "30% off rugs", received_at=RECEIVED), []) for i in range(3)]
    updates = [EmailUpdate(i, find_discounts(make_email("x", "30% off rugs")), "clean", "body", True) for i in ids]

    assert list(repo.apply_updates(updates)) == [2, 3]
    assert repo.kind_counts() == {"percent_off": 3}
    assert {e.email.snippet for e in repo.all_emails()} == {"clean"}

    # Again, without new text: the discounts are replaced, the text stays.
    assert list(repo.apply_updates(EmailUpdate(i, []) for i in ids[:1])) == [1]
    assert repo.kind_counts() == {"percent_off": 2}
    assert {e.email.body_text for e in repo.all_emails()} == {"body"}


def test_delete_removes_discounts_and_categories(private_db):
    repo = private_db.open(batch_size=2)
    ids = []
    for i, sender in enumerate(["a@r.dealsite.com", "b@r.dealsite.com", "c@r.dealsite.com", "d@jcrew.com"]):
        email = make_email(f"g{i}", "40% off tailored styles with code VIP", received_at=RECEIVED, sender_email=sender)
        ids.append(repo.save(email, find_discounts(email)))

    assert repo.senders()[3] == (ids[3], "d@jcrew.com")
    assert repo.delete(ids[:3]) == 3  # across two batches, in one transaction

    assert [e.email.gmail_id for e in repo.all_emails()] == ["g3"]
    for table in ("discount_categories", "discount_conditions"):
        assert private_db.rows(f"SELECT COUNT(DISTINCT discount_id) FROM {table}") == [(1,)]


def test_set_promotions(private_db):
    repo = private_db.open()
    repo.save(make_email("old", received_at=RECEIVED - timedelta(days=1)), [])
    repo.save(make_email("p", received_at=RECEIVED), [])
    repo.save(make_email("q", received_at=RECEIVED), [])
    assert repo.set_promotions({"p", "not stored"}, since=RECEIVED) == 2
    assert {e.email.gmail_id: e.email.is_promotion for e in repo.all_emails()} == {"old": None, "p": True, "q": False}
    assert repo.set_promotions(set(), since=RECEIVED) == 2
    assert [e.email.is_promotion for e in repo.all_emails()] == [None, False, False]


def test_streams_emails_with_discounts(private_db):
    repo = private_db.open()
    for gid, subject in [("a", "40% off rugs + free shipping"), ("b", "Hello"), ("c", "30% off")]:
        e = make_email(gid, subject, sender_email="x@westelm.com")
        repo.save(e, find_discounts(e))
    got = [(e.gmail_id, [d.raw_text for d in ds], [t for d in ds for t in d.categories])
           for e, ds in repo.emails_with_discounts()]
    assert [(g, r) for g, r, _ in got] == [("a", ["40% off", "free shipping"]), ("c", ["30% off"])]
    assert [t.method for t in got[1][2]] == ["sender"]  # West Elm's usual category


def test_the_same_amount_on_two_things_is_stored_twice(private_db):
    repo = private_db.open()
    both = make_email("g", "Sale", body_text="80% off artificial trees\n80% off Holiday ornaments")
    for _ in range(2):  # saving again adds nothing
        repo.save(both, find_discounts(both))
    assert repo.kind_counts() == {"percent_off": 2}
    # Nor does the same offer on nothing in particular, twice.
    plain = Discount(kind="percent_off", raw_text="80% off")
    repo.save(make_email("h"), [plain, plain])
    assert repo.kind_counts() == {"percent_off": 3}
