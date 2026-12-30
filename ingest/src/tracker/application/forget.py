"""Delete the stored emails of senders on the ignore list, without contacting the mail source.

Ingest and backfill already skip ignored senders; this removes what was stored
before a sender was ignored. The only command that deletes data, so it runs
when asked, with a dry run first (write=False).
"""

from collections import Counter
from dataclasses import dataclass

from tracker.application.ports import EmailRepository, Totals
from tracker.domain.company import company_id


@dataclass(frozen=True)
class ForgetResult:
    written: bool
    ignore: frozenset[str]
    emails: Counter  # company id -> stored emails (deleted, when written)
    before: Totals
    after: Totals | None  # None on a dry run


class ForgetSenders:
    def __init__(self, repo: EmailRepository, ignore: frozenset[str]):
        self._repo = repo
        self._ignore = ignore

    def run(self, write: bool) -> ForgetResult:
        before = self._repo.totals()
        matched = [(email_id, company) for email_id, sender in self._repo.senders()
                   if (company := company_id(sender)) in self._ignore]
        if write and matched:
            self._repo.delete([email_id for email_id, _ in matched])
        return ForgetResult(
            written=write, ignore=self._ignore, emails=Counter(company for _, company in matched),
            before=before, after=self._repo.totals() if write else None,
        )
