"""In-memory stand-ins for the ports, so use cases can be tested without Gmail or a database."""

import itertools
from collections import Counter
from datetime import datetime, timedelta, timezone

from tracker.application.ports import EmailUpdate, Totals
from tracker.domain.models import Discount, Email, StoredEmail


def make_email(gmail_id: str, subject: str = "", received_at: datetime | None = None, **kw) -> Email:
    return Email(gmail_id=gmail_id, sender_email=kw.pop("sender_email", "deals@example.com"),
                 received_at=received_at or datetime(2026, 12, 1, tzinfo=timezone.utc), subject=subject, **kw)


class FakeMailSource:
    def __init__(self, emails: list[Email], promotion_ids: set[str] = frozenset()):
        self.emails = {e.gmail_id: e for e in emails}
        self.promotion_ids = set(promotion_ids)
        self.fetched: list[str] = []
        self.listed_since: list[datetime] = []

    def list_ids(self, since, limit):
        self.listed_since.append(since)
        ids = [e.gmail_id for e in sorted(self.emails.values(), key=lambda e: e.received_at, reverse=True)
               if e.received_at > since]
        return ids if limit is None else ids[:limit]

    def list_promotion_ids(self, since):
        self.listed_since.append(since)
        return set(self.promotion_ids)

    def fetch(self, message_id):
        self.fetched.append(message_id)
        return self.emails[message_id]


class InMemoryRepository:
    def __init__(self, emails: list[Email] = ()):
        self._ids = itertools.count(1)
        self.emails: dict[int, Email] = {}
        self.discounts: dict[int, list[Discount]] = {}
        for e in emails:
            self.save(e, [])

    def _id_of(self, gmail_id):
        return next((i for i, e in self.emails.items() if e.gmail_id == gmail_id), None)

    def newest_received_at(self):
        return max((e.received_at for e in self.emails.values()), default=None)

    def oldest_received_at(self):
        return min((e.received_at for e in self.emails.values()), default=None)

    def has(self, gmail_id):
        return self._id_of(gmail_id) is not None

    def save(self, email, discounts):
        existing = self._id_of(email.gmail_id)
        if existing is not None:
            return existing
        email_id = next(self._ids)
        self.emails[email_id] = email
        self.discounts[email_id] = list(discounts)
        return email_id

    def all_emails(self):
        return [StoredEmail(i, e) for i, e in sorted(self.emails.items())]

    def senders(self):
        return [(i, e.sender_email) for i, e in sorted(self.emails.items())]

    def delete(self, email_ids):
        deleted = [i for i in email_ids if self.emails.pop(i, None) is not None]
        for i in deleted:
            del self.discounts[i]
        return len(deleted)

    def kind_counts(self):
        return dict(Counter(d.kind for ds in self.discounts.values() for d in ds))

    def totals(self):
        return Totals(len(self.emails), sum(bool(d) for d in self.discounts.values()),
                      sum(len(d) for d in self.discounts.values()))

    def apply_updates(self, updates: list[EmailUpdate]):
        done = 0
        for u in updates:
            if u.text_changed:
                self.emails[u.email_id] = self.emails[u.email_id].with_text(u.snippet, u.body_text)
            self.discounts[u.email_id] = list(u.discounts)
            done += 1
        yield done

    def set_promotions(self, promotion_ids, since):
        updated = 0
        for i, e in self.emails.items():
            if e.received_at >= since:
                self.emails[i] = Email(**{**e.__dict__, "is_promotion": e.gmail_id in promotion_ids})
                updated += 1
        return updated


    def emails_with_discounts(self):
        for i, e in sorted(self.emails.items()):
            if self.discounts[i]:
                yield e, self.discounts[i]


class InMemoryPublicStore:
    def __init__(self):
        self.snapshot = None
        self.published_at = None

    def replace(self, snapshot, published_at):
        self.snapshot, self.published_at = snapshot, published_at


class FixedClock:
    def __init__(self, now: datetime):
        self.moment = now

    def now(self):
        return self.moment

    def advance(self, **kw):
        self.moment += timedelta(**kw)
