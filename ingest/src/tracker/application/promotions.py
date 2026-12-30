"""Record which stored emails are in Gmail's Promotions tab.

Emails fetched from now on get this from their labels. This fills it in for
emails stored before, by listing the Promotions ids (cheap: about 500 ids per
request) instead of fetching every email again. The public site uses it to
leave out personal emails that only matched a subject keyword, like a job
"offer" or a bank's "savings" statement.
"""

import logging
from dataclasses import dataclass
from datetime import timedelta

from tracker.application.ports import EmailRepository, MailSource

log = logging.getLogger(__name__)

# Start the listing a day before the oldest stored email, so none is missed.
MARGIN = timedelta(days=1)


@dataclass(frozen=True)
class SyncPromotionsResult:
    promotion_ids: int  # ids Gmail listed in Promotions
    updated: int  # stored emails marked in or out of Promotions


class SyncPromotions:
    def __init__(self, source: MailSource, repo: EmailRepository):
        self._source = source
        self._repo = repo

    def run(self) -> SyncPromotionsResult:
        oldest = self._repo.oldest_received_at()
        if oldest is None:
            return SyncPromotionsResult(0, 0)
        since = oldest - MARGIN
        log.info(f"Listing Promotions emails since {since:%b %d, %Y}...")
        ids = self._source.list_promotion_ids(since)
        return SyncPromotionsResult(len(ids), self._repo.set_promotions(ids, since))
