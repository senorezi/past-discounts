"""Fetch every matching email since a date. Resumable: emails already stored are skipped."""

import logging
from dataclasses import dataclass
from datetime import datetime

from tracker.application.ports import Clock, EmailRepository, MailSource, Totals
from tracker.domain.company import company_id
from tracker.domain.detection import find_discounts

log = logging.getLogger(__name__)

PROGRESS_EVERY = 250


@dataclass(frozen=True)
class BackfillResult:
    added: int
    with_discounts: int
    totals: Totals
    skipped: int = 0  # emails from ignored senders, fetched but not stored


class Backfill:
    def __init__(self, source: MailSource, repo: EmailRepository, clock: Clock,
                 ignore: frozenset[str] = frozenset()):
        """ignore: company ids (sender domains) whose emails are never stored."""
        self._source = source
        self._repo = repo
        self._clock = clock
        self._ignore = ignore

    def run(self, since: datetime) -> BackfillResult:
        log.info(f"Listing emails since {since.strftime('%b %d, %Y')}...")
        ids = [i for i in self._source.list_ids(since, limit=None) if not self._repo.has(i)]
        log.info(f"{len(ids)} emails to fetch (already-stored emails skipped).")

        start, with_discounts, skipped = self._clock.now(), 0, 0
        for n, message_id in enumerate(ids, 1):
            email = self._source.fetch(message_id)
            if company_id(email.sender_email) in self._ignore:
                skipped += 1
            else:
                discounts = find_discounts(email)
                self._repo.save(email, discounts)
                with_discounts += bool(discounts)
            if n % PROGRESS_EVERY == 0 or n == len(ids):
                elapsed = (self._clock.now() - start).total_seconds()
                eta = elapsed / n * (len(ids) - n)
                log.info(f"  {n}/{len(ids)} fetched, {int(elapsed // 60)}m elapsed, "
                         f"~{int(eta // 60)}m left (now at {email.received_at:%Y-%m-%d})")

        return BackfillResult(added=len(ids) - skipped, with_discounts=with_discounts,
                              totals=self._repo.totals(), skipped=skipped)
