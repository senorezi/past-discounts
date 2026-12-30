"""Re-run discount detection on every stored email, without contacting the mail source.

Cleans each email's stored preview text and body, detects its discounts again
with the current rules, and (unless it's a dry run) replaces its stored
discounts. Returns the numbers for a coverage report.
"""

import collections
import logging
from collections.abc import Iterator
from dataclasses import dataclass, field

from tracker.application.ports import EmailRepository, EmailUpdate
from tracker.domain.detection import find_discounts
from tracker.domain.models import DESCRIBED_KINDS, FROM_PHRASE, PERCENT_OFF, Discount
from tracker.domain.text import clean_text

log = logging.getLogger(__name__)


@dataclass
class ReclassifyReport:
    written: bool
    total: int = 0
    before: dict[str, int] = field(default_factory=dict)  # stored discounts per kind, before
    after: collections.Counter = field(default_factory=collections.Counter)  # detected now
    stats: collections.Counter = field(default_factory=collections.Counter)
    scopes: collections.Counter = field(default_factory=collections.Counter)
    categories: collections.Counter = field(default_factory=collections.Counter)  # (category, method)
    conditions: collections.Counter = field(default_factory=collections.Counter)
    sources: collections.Counter = field(default_factory=collections.Counter)
    # (subject, percent-off discounts) for each email that has one
    samples: list[tuple[str | None, list[Discount]]] = field(default_factory=list)


class Reclassify:
    def __init__(self, repo: EmailRepository):
        self._repo = repo

    def run(self, write: bool) -> ReclassifyReport:
        report = ReclassifyReport(written=write, before=self._repo.kind_counts())
        emails = self._repo.all_emails()
        report.total = len(emails)
        updates = self._detect(emails, report)
        if write:
            for done in self._repo.apply_updates(updates):
                log.info(f"  {done}/{len(emails)} emails")
        else:
            collections.deque(updates, maxlen=0)  # run detection for the report only
        return report

    @staticmethod
    def _detect(emails, report: ReclassifyReport) -> Iterator[EmailUpdate]:
        stats = report.stats
        for stored in emails:
            original = stored.email
            snippet, body = clean_text(original.snippet), clean_text(original.body_text)
            changed = snippet != original.snippet or body != original.body_text
            found = find_discounts(original.with_text(snippet, body))

            stats["cleaned"] += changed
            for d in found:
                report.after[d.kind] += 1
                if d.kind in DESCRIBED_KINDS:
                    report.scopes[d.scope] += 1
                    report.sources[d.source] += 1
                    report.conditions.update(d.conditions)
                    for tag in d.categories:
                        report.categories[(tag.category, tag.method)] += 1
            pct = [d for d in found if d.kind == PERCENT_OFF]
            if pct:
                stats["pct_emails"] += 1
                stats["pct_items"] += any(d.items for d in pct)
                stats["pct_scope"] += any(d.scope for d in pct)
                stats["pct_phrase_cat"] += any(t.method == FROM_PHRASE for d in pct for t in d.categories)
                stats["pct_any_cat"] += any(d.categories for d in pct)
                stats["pct_scope_or_cat"] += any(d.scope or d.categories for d in pct)
                report.samples.append((original.subject, pct))

            yield EmailUpdate(email_id=stored.id, discounts=found, snippet=snippet,
                              body_text=body, text_changed=changed)
