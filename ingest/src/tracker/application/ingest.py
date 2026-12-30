"""Fetch the emails received since the last run and store them with their discounts."""

from dataclasses import dataclass
from datetime import datetime, timedelta

from tracker.application.ports import Clock, EmailRepository, MailSource
from tracker.domain.company import company_id
from tracker.domain.detection import find_discounts
from tracker.domain.models import Discount, Email

MAX_MESSAGES = 1000
FIRST_RUN_LOOKBACK = timedelta(hours=24)
# Re-check a little before the newest stored email, in case of delayed delivery.
OVERLAP = timedelta(hours=1)


@dataclass(frozen=True)
class SavedEmail:
    email: Email
    discounts: list[Discount]


@dataclass(frozen=True)
class IngestResult:
    window_start: datetime
    window_end: datetime
    saved: list[SavedEmail]  # newest first
    skipped: int = 0  # emails from ignored senders, fetched but not stored


class IngestNewEmails:
    def __init__(self, source: MailSource, repo: EmailRepository, clock: Clock,
                 max_messages: int = MAX_MESSAGES, ignore: frozenset[str] = frozenset()):
        """ignore: company ids (sender domains) whose emails are never stored."""
        self._source = source
        self._repo = repo
        self._clock = clock
        self._max_messages = max_messages
        self._ignore = ignore

    def window_start(self) -> datetime:
        newest = self._repo.newest_received_at()
        if newest is None:
            return self._clock.now() - FIRST_RUN_LOOKBACK
        return newest - OVERLAP

    def run(self) -> IngestResult:
        since = self.window_start()
        saved, skipped = [], 0
        for message_id in self._source.list_ids(since, limit=self._max_messages):
            if self._repo.has(message_id):
                continue
            email = self._source.fetch(message_id)
            # The sender is known only after fetching. An ignored email newer than every
            # stored one is fetched again next run (within OVERLAP); that's a few fetches.
            if company_id(email.sender_email) in self._ignore:
                skipped += 1
                continue
            discounts = find_discounts(email)
            self._repo.save(email, discounts)
            saved.append(SavedEmail(email, discounts))
        saved.sort(key=lambda s: s.email.received_at, reverse=True)
        return IngestResult(window_start=since, window_end=self._clock.now(), saved=saved, skipped=skipped)
