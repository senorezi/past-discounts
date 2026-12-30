"""The things the tracker stores: emails, the discounts found in them, and their categories."""

from dataclasses import dataclass, field, replace
from datetime import datetime

# Discount kinds, as stored in discounts.kind.
PERCENT_OFF = "percent_off"
AMOUNT_OFF = "amount_off"
FREE_SHIPPING = "free_shipping"
BOGO = "bogo"
CODE = "code"
DESCRIBED_KINDS = (PERCENT_OFF, AMOUNT_OFF)  # kinds that get scope, categories and conditions

# Where a discount was found, in the order they're searched.
SOURCES = ("subject", "snippet", "alt", "body")

# How a category was decided (discount_categories.method).
FROM_PHRASE = "phrase"  # named in the email
FROM_SENDER = "sender"  # the store's usual category


@dataclass(frozen=True)
class CategoryTag:
    category: str  # apparel | home | travel | ...
    method: str  # FROM_PHRASE | FROM_SENDER


@dataclass
class Discount:
    kind: str
    raw_text: str  # exact matched text, e.g. "Extra 30% Off"
    value: float | None = None  # 30 for "30% off", 25 for "$25 off"
    is_up_to: bool = False  # "up to X" or a range: a best case, not a flat discount
    code: str | None = None  # the promo code when kind is CODE
    source: str | None = None  # subject | snippet | alt | body
    scope: str | None = None  # sitewide | sale | select | category | None (unknown)
    items: str | None = None  # what the offer names, e.g. "tailored styles"
    categories: list[CategoryTag] = field(default_factory=list)
    conditions: list[str] = field(default_factory=list)  # keys from conditions.CONDITIONS


@dataclass(frozen=True)
class Email:
    gmail_id: str
    sender_email: str  # lowercased address
    received_at: datetime  # UTC
    sender_name: str | None = None
    subject: str | None = None
    snippet: str | None = None  # Gmail's ~200-character preview
    body_text: str | None = None  # plain-text body
    html_extras: str | None = None  # JSON: image alt text and ld+json blocks
    is_promotion: bool | None = None  # in Gmail's Promotions tab; None if unknown

    def with_text(self, snippet: str | None, body_text: str | None) -> "Email":
        return replace(self, snippet=snippet, body_text=body_text)


@dataclass(frozen=True)
class StoredEmail:
    """An email as read back from storage, with its row id."""

    id: int
    email: Email
