"""Rebuild the public database from the private one.

Runs after every ingest and reclassify. The website only ever reads what this
writes, so this is where personal details are kept out (see
domain.publishing and domain.redaction).
"""

from dataclasses import dataclass
from datetime import tzinfo

from tracker.application.ports import Clock, EmailRepository, PublicStore
from tracker.domain.publishing import PublishRules, Snapshot, build_snapshot
from tracker.domain.redaction import Redactor, find_leaks


@dataclass(frozen=True)
class PublishResult:
    snapshot: Snapshot
    redactor: Redactor  # its counts and examples, for the report
    leaks: list[tuple[str, str]]  # (term found, the text it's in), from an independent check


class PublishReadModel:
    def __init__(self, repo: EmailRepository, store: PublicStore, rules: PublishRules,
                 redactor: Redactor, tz: tzinfo, tz_name: str, clock: Clock):
        self._repo = repo
        self._store = store
        self._rules = rules
        self._redactor = redactor
        self._tz = tz
        self._tz_name = tz_name
        self._clock = clock

    def run(self) -> PublishResult:
        snapshot = build_snapshot(self._repo.emails_with_discounts(), self._rules, self._redactor,
                                  self._tz, self._tz_name)
        self._store.replace(snapshot, published_at=self._clock.now())
        return PublishResult(snapshot, self._redactor, self._leaks(snapshot))

    def _leaks(self, snapshot: Snapshot) -> list[tuple[str, str]]:
        texts = [c.name for c in snapshot.companies]
        for email in snapshot.emails:
            texts.append(email.subject)
            for d in email.deals:
                texts.append(d.items or "")
                if d.context:
                    texts.append(f"{d.context.before}{d.context.match}{d.context.after}")
        return [(leak, text) for text in texts
                for leak in find_leaks(text, self._redactor.terms, self._redactor.keep)]
