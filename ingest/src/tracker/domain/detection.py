"""Finding discounts in an email: percent off, dollar amounts off, codes, free shipping, BOGO.

Regular expressions search four places, in this order: the subject, Gmail's
preview text, image alt text, and the body. A discount found in several places
is kept once, with the first place it was found as its source, unless it names
something else there ("80% off trees" and "80% off ornaments"). The body comes
last because most of it is the store's menu and footer.
"""

import re

from tracker.domain import classification
from tracker.domain.conditions import combine, conditions_at
from tracker.domain.models import (
    AMOUNT_OFF, BOGO, CODE, DESCRIBED_KINDS, FREE_SHIPPING, FROM_SENDER, PERCENT_OFF, SOURCES,
    CategoryTag, Discount, Email,
)
from tracker.domain.text import alt_texts, clean_text, without_links

# A percentage, or a range of them: "30%", "30 %", "40-70%", "10%–30%".
PERCENT = r"(?:\d{1,2}%?\s*[-–]\s*)?\d{1,2}\s?%"
DISCOUNT_PATTERNS = [
    # "30% off", "30%off", "40%* off", "Up to 60% Off", "Extra 10-30% off"
    (PERCENT_OFF, re.compile(rf"\b(?:up to |extra |save |an extra )?{PERCENT}\**\s*off\b", re.I)),
    (PERCENT_OFF, re.compile(rf"\bsave (?:up to )?{PERCENT}", re.I)),
    (AMOUNT_OFF, re.compile(r"(?:up to |extra |save )?\$\d+(?:\.\d{2})?\*? off\b", re.I)),
    (AMOUNT_OFF, re.compile(r"\bsave (?:up to )?\$\d+(?:\.\d{2})?", re.I)),
    (BOGO, re.compile(r"\b(?:BOGO|buy one,? get one(?: free| \d+% off)?)\b", re.I)),
    (FREE_SHIPPING, re.compile(r"\bfree shipping\b", re.I)),
]
CODE_PATTERN = re.compile(
    r"(?i:(?:promo|coupon|discount|offer)?\s*code)\s*[:\-]?\s*\"?([A-Z0-9]{4,20})\b"
)
NUMBER = re.compile(r"\d+(?:\.\d+)?")
RANGE = re.compile(r"\d\s*%?\s*[-–]\s*\d")


def _discounts_in(text: str, source: str, subject: str) -> list[Discount]:
    """Every discount in one piece of text, before duplicates are removed."""
    found = []
    for kind, pattern in DISCOUNT_PATTERNS:
        for match in pattern.finditer(text):
            raw = " ".join(match.group(0).split())
            numbers = [float(n) for n in NUMBER.findall(raw)]
            discount = Discount(
                kind=kind,
                raw_text=raw,
                value=max(numbers) if numbers else None,
                # A range ("40-70% off") is a best case, like "up to 70% off".
                is_up_to="up to" in raw.lower() or bool(RANGE.search(raw)),
                source=source,
            )
            if kind in DESCRIBED_KINDS:
                d = classification.describe(text, match.start(), match.end(), subject)
                discount.scope, discount.items, discount.categories = d.scope, d.items, d.categories
                discount.conditions = conditions_at(text, match.start(), match.end())
            found.append(discount)
    for match in CODE_PATTERN.finditer(text):
        code = match.group(1)
        if any(c.isdigit() for c in code) or code.isupper():
            found.append(Discount(kind=CODE, raw_text=f"code {code}", code=code, source=source))
    return found


def _repeats(raw: str, kept: str) -> bool:
    """Whether a discount is another mention of one already kept: "30% off" after "Up to 30% off".

    "5% off" after "25% off" isn't: the match can't start in the middle of a number.
    """
    return re.search(rf"(?<!\d){re.escape(raw.lower())}", kept.lower()) is not None


def _says_nothing(d: Discount) -> bool:
    return d.scope is None and not d.items


def _words(items: str) -> set[str]:
    """The words of a name, without a plural's "s", to compare two names."""
    return {w.removesuffix("s") for w in re.findall(r"[^\W\d_]{3,}", items.lower())}


def _copy_of(d: Discount, unique: list[Discount]) -> int | None:
    """Which kept discount this is another mention of, or None if it's a new one.

    The same percentage on something else is a new one. Only when both name what they're on:
    "30% off shoes" after "30% off sitewide" adds nothing.
    """
    first = next((i for i, k in enumerate(unique) if _repeats(d.raw_text, k.raw_text)), None)
    if first is None or d.kind != PERCENT_OFF or not d.items:
        return first
    same = [i for i, k in enumerate(unique) if k.raw_text.lower() == d.raw_text.lower()]
    if first not in same or not all(unique[i].items for i in same):
        return first
    words = _words(d.items)
    return next((i for i in same if words & _words(unique[i].items) or not words), None)


def find_discounts(email: Email) -> list[Discount]:
    """The discounts in an email.

    Looks in the subject, preview text, image alt text and body, in that order.
    A discount found more than once keeps the first place it was found, and
    takes what it applies to from a later copy if the first said nothing. The
    same percentage on two different things is two discounts.
    Offers that name nothing get the sender's usual category, if it has one.
    """
    subject = clean_text(email.subject or "")
    texts = {
        "subject": subject,
        "snippet": clean_text(email.snippet or ""),
        "alt": "\n".join(alt_texts(email.html_extras)),
        "body": without_links(clean_text(email.body_text or "")),
    }
    found = [d for source in SOURCES for d in _discounts_in(texts[source], source, subject)]

    unique: list[Discount] = []
    mentions: list[list[list[str]]] = []  # each kept discount's conditions, one list per mention
    for d in found:
        i = _copy_of(d, unique)
        if i is None:
            unique.append(d)
            mentions.append([d.conditions])
            continue
        kept = unique[i]
        if d.raw_text.lower() == kept.raw_text.lower():
            mentions[i].append(d.conditions)
        if (kept.scope is None and d.scope is not None) or (_says_nothing(kept) and d.items):
            kept.scope, kept.items, kept.categories = d.scope, d.items, d.categories
    for d, conditions in zip(unique, mentions, strict=True):
        d.conditions = combine(conditions)

    fallback = classification.sender_category(email.sender_email or "")
    if fallback:
        for d in unique:
            if d.kind in DESCRIBED_KINDS and not d.categories and d.scope not in ("sitewide", "sale"):
                d.categories = [CategoryTag(fallback, FROM_SENDER)]
    return unique
