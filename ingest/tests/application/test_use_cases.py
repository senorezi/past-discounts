from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from tests.application.fakes import (
    FakeMailSource, FixedClock, InMemoryPublicStore, InMemoryRepository, make_email,
)
from tracker.application.backfill import Backfill
from tracker.application.forget import ForgetSenders
from tracker.application.ingest import FIRST_RUN_LOOKBACK, OVERLAP, IngestNewEmails
from tracker.application.promotions import MARGIN, SyncPromotions
from tracker.application.publish import PublishReadModel
from tracker.application.reclassify import Reclassify
from tracker.domain.detection import find_discounts
from tracker.domain.publishing import PublishRules
from tracker.domain.redaction import Redactor

NOW = datetime(2026, 12, 4, 11, 0, tzinfo=timezone.utc)


def at(hours_ago: float) -> datetime:
    return NOW - timedelta(hours=hours_ago)


class TestIngest:
    def test_first_run_looks_back_24_hours(self):
        source = FakeMailSource([])
        IngestNewEmails(source, InMemoryRepository(), FixedClock(NOW)).run()
        assert source.listed_since == [NOW - FIRST_RUN_LOOKBACK]

    def test_starts_an_hour_before_the_newest_stored_email(self):
        source = FakeMailSource([])
        repo = InMemoryRepository([make_email("old", received_at=at(10))])
        IngestNewEmails(source, repo, FixedClock(NOW)).run()
        assert source.listed_since == [at(10) - OVERLAP]

    def test_saves_new_emails_with_their_discounts_newest_first(self):
        stored = make_email("a", "Old news", received_at=at(5))
        new1 = make_email("b", "30% off sitewide", received_at=at(3))
        new2 = make_email("c", "Free shipping today", received_at=at(1))
        source = FakeMailSource([stored, new1, new2])
        repo = InMemoryRepository([stored])

        result = IngestNewEmails(source, repo, FixedClock(NOW)).run()

        assert source.fetched == ["c", "b"]  # "a" is already stored: not fetched again
        assert [s.email.gmail_id for s in result.saved] == ["c", "b"]
        assert [d.raw_text for d in result.saved[1].discounts] == ["30% off"]
        assert repo.totals().emails == 3

    def test_skips_ignored_senders_subdomains_included(self):
        ignored = make_email("a", "89% off spa days", received_at=at(2), sender_email="noreply@r.dealsite.com")
        kept = make_email("b", "30% off", received_at=at(1))
        repo = InMemoryRepository()

        result = IngestNewEmails(FakeMailSource([ignored, kept]), repo, FixedClock(NOW),
                                 ignore=frozenset({"dealsite.com"})).run()

        assert [s.email.gmail_id for s in result.saved] == ["b"]
        assert result.skipped == 1
        assert not repo.has("a")


def test_backfill_skips_stored_emails_and_counts_deals():
    emails = [make_email(str(i), "25% off" if i % 2 else "Hello", received_at=at(i)) for i in range(1, 5)]
    repo = InMemoryRepository([emails[0]])
    result = Backfill(FakeMailSource(emails), repo, FixedClock(NOW)).run(at(100))
    assert (result.added, result.with_discounts, result.totals.emails) == (3, 1, 4)


def test_backfill_skips_ignored_senders():
    emails = [make_email("1", "25% off", received_at=at(1), sender_email="deals@deals.tickets.com"),
              make_email("2", "25% off", received_at=at(2))]
    repo = InMemoryRepository()
    result = Backfill(FakeMailSource(emails), repo, FixedClock(NOW), ignore=frozenset({"tickets.com"})).run(at(100))
    assert (result.added, result.skipped, result.with_discounts) == (1, 1, 1)
    assert not repo.has("1")


class TestForget:
    def repo(self):
        repo = InMemoryRepository()
        for gmail_id, sender in [("a", "noreply@r.dealsite.com"), ("b", "hi@mail.prints.com"),
                                 ("c", "deals@shop.com"), ("d", "noreply@r.dealsite.com")]:
            email = make_email(gmail_id, "30% off", sender_email=sender)
            repo.save(email, find_discounts(email))
        return repo

    def test_deletes_only_ignored_senders(self):
        repo = self.repo()
        result = ForgetSenders(repo, frozenset({"dealsite.com", "rides.com"})).run(write=True)

        assert result.emails == {"dealsite.com": 2}
        assert (result.before.emails, result.after.emails, result.after.discounts) == (4, 2, 2)
        assert sorted(e.email.gmail_id for e in repo.all_emails()) == ["b", "c"]

    def test_dry_run_changes_nothing(self):
        repo = self.repo()
        result = ForgetSenders(repo, frozenset({"dealsite.com"})).run(write=False)
        assert result.emails == {"dealsite.com": 2} and result.after is None
        assert repo.totals().emails == 4


def test_reclassify_cleans_text_and_replaces_discounts():
    repo = InMemoryRepository([make_email("a", "Sale", snippet="40%&nbsp;off rugs", received_at=at(1))])

    report = Reclassify(repo).run(write=False)
    assert report.after["percent_off"] == 1
    assert repo.discounts[1] == []  # report only: nothing written

    report = Reclassify(repo).run(write=True)
    assert report.stats["cleaned"] == 1
    assert repo.emails[1].snippet == "40% off rugs"
    assert [(d.raw_text, d.items) for d in repo.discounts[1]] == [("40% off", "rugs")]


def test_sync_promotions_marks_stored_emails():
    repo = InMemoryRepository([make_email("p", received_at=at(2)), make_email("q", received_at=at(1))])
    source = FakeMailSource([], promotion_ids={"p", "unrelated"})

    result = SyncPromotions(source, repo).run()

    assert source.listed_since == [at(2) - MARGIN]
    assert (result.promotion_ids, result.updated) == (2, 2)
    assert [e.is_promotion for e in repo.emails.values()] == [True, False]


def test_publish_writes_a_redacted_snapshot_and_checks_for_leaks():
    repo = InMemoryRepository()
    for gid, subject in [("a", "Jane, 30% off sitewide"), ("b", "40% off rugs"), ("c", "Hello")]:
        email = make_email(gid, subject, is_promotion=True, received_at=at(1))
        repo.save(email, find_discounts(email))
    store = InMemoryPublicStore()

    result = PublishReadModel(repo, store, PublishRules(min_emails=1), Redactor(["Jane"]), ZoneInfo("UTC"),
                              "UTC", FixedClock(NOW)).run()

    assert store.published_at == NOW
    assert [e.subject for e in store.snapshot.emails] == ["30% off sitewide", "40% off rugs"]
    assert result.leaks == []
    assert result.redactor.counts["name"] == 1


def test_sync_promotions_with_nothing_stored():
    source = FakeMailSource([])
    assert SyncPromotions(source, InMemoryRepository()).run().updated == 0
    assert source.listed_since == []
