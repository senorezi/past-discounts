"""What the use cases need from the outside world. Adapters in tracker.infrastructure implement these."""

from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from tracker.domain.models import Discount, Email, StoredEmail
from tracker.domain.publishing import Snapshot


class MailSource(Protocol):
    """A mailbox to read discount emails from (Gmail in production)."""

    def list_ids(self, since: datetime, limit: int | None) -> list[str]:
        """Ids of matching emails received after `since`, newest first, at most `limit`."""
        ...

    def list_promotion_ids(self, since: datetime) -> set[str]:
        """Ids of every email in the Promotions tab received after `since`."""
        ...

    def fetch(self, message_id: str) -> Email:
        """One email, with its body and HTML extras."""
        ...


@dataclass(frozen=True)
class EmailUpdate:
    """New text and discounts for a stored email (reclassify)."""

    email_id: int
    discounts: list[Discount]
    snippet: str | None = None  # set only when the stored text changed
    body_text: str | None = None
    text_changed: bool = False


@dataclass(frozen=True)
class Totals:
    emails: int
    emails_with_discounts: int
    discounts: int


class EmailRepository(Protocol):
    """Where emails and their discounts are stored (the private database)."""

    def newest_received_at(self) -> datetime | None: ...

    def oldest_received_at(self) -> datetime | None: ...

    def has(self, gmail_id: str) -> bool: ...

    def save(self, email: Email, discounts: list[Discount]) -> int:
        """Store an email and its discounts in one transaction. Returns the email's id.

        An email already stored is left as it is.
        """
        ...

    def all_emails(self) -> list[StoredEmail]: ...

    def senders(self) -> list[tuple[int, str]]:
        """(email id, sender address) for every stored email, without the text."""
        ...

    def delete(self, email_ids: list[int]) -> int:
        """Delete emails with their discounts and categories, in one transaction. Returns emails deleted."""
        ...

    def kind_counts(self) -> dict[str, int]:
        """Stored discounts per kind."""
        ...

    def totals(self) -> Totals: ...

    def apply_updates(self, updates: Iterable[EmailUpdate]) -> Iterator[int]:
        """Replace stored text and discounts, in batches.

        Yields the number of emails done after each committed batch.
        """
        ...

    def set_promotions(self, promotion_ids: set[str], since: datetime) -> int:
        """Mark emails received after `since` as in Promotions or not. Returns emails updated."""
        ...

    def emails_with_discounts(self) -> Iterator[tuple[Email, list[Discount]]]:
        """Every email that has a discount, with its discounts in the order found. Streamed."""
        ...


class PublicStore(Protocol):
    """Where the public website reads from (the public database)."""

    def replace(self, snapshot: Snapshot, published_at: datetime) -> None:
        """Swap the whole public view for a new one, all at once."""
        ...


class Clock(Protocol):
    def now(self) -> datetime:
        """The current time, in UTC."""
        ...
