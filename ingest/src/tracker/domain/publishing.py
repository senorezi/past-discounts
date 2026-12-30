"""What the public website may show, built from the private emails.

Only public fields leave this module: no email bodies, preview text, Gmail
ids, sender addresses or promo codes. An email is published only if it
passes PublishRules; text is passed through a Redactor; companies with too
few published emails are dropped.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, tzinfo

from tracker.domain.company import company_id, display_name
from tracker.domain.context import Context, clean_for_context, context_around, matcher
from tracker.domain.models import CODE, CategoryTag, Discount, Email
from tracker.domain.redaction import Redactor, looks_personal

# Senders at these domains are people, not stores.
PERSONAL_DOMAINS = frozenset({
    "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "outlook.com", "hotmail.com", "live.com",
    "msn.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com",
})
# Promo codes are left out: many are personal, single-use codes.
PUBLIC_KINDS_EXCLUDE = {CODE}
MIN_EMAILS = 3

# Reasons an email or company isn't published.
BLOCKED = "on the blocklist"
IGNORED = "on the ignore list"
PERSONAL = "from a personal email domain"
NOT_PROMOTION = "not in Promotions"
ONLY_CODES = "only promo codes"
TOO_FEW = "company has fewer than {} published emails"


@dataclass(frozen=True)
class PublishRules:
    block: frozenset[str] = frozenset()  # company ids never published
    allow: frozenset[str] = frozenset()  # company ids published even when not in Promotions
    min_emails: int = MIN_EMAILS
    ignore: frozenset[str] = frozenset()  # company ids never stored, so never published either

    def exclusion(self, email: Email, company: str) -> str | None:
        """Why an email can't be published, or None if it can."""
        if company in self.ignore:  # stored before it was ignored, and not deleted yet (tracker forget)
            return IGNORED
        if company in self.block:
            return BLOCKED
        if company in PERSONAL_DOMAINS:
            return PERSONAL
        if not email.is_promotion and company not in self.allow:
            return NOT_PROMOTION
        return None


@dataclass(frozen=True)
class PublicDeal:
    kind: str
    raw_text: str
    value: float | None
    is_up_to: bool
    scope: str | None
    items: str | None
    in_subject: bool
    context: Context | None
    categories: list[CategoryTag]
    conditions: list[str]  # keys from conditions.CONDITIONS


@dataclass(frozen=True)
class PublicEmail:
    company_id: str
    received_at: datetime  # UTC
    local_date: date  # in the site's time zone
    week: date  # Monday of local_date's week
    subject: str
    deals: list[PublicDeal]


@dataclass(frozen=True)
class PublicCompany:
    id: str  # sender domain, e.g. brooksbrothers.com
    name: str  # the display name it uses most often
    emails: int


@dataclass
class Snapshot:
    companies: list[PublicCompany]
    emails: list[PublicEmail]  # oldest first
    timezone: str
    excluded_emails: Counter = field(default_factory=Counter)  # reason -> emails
    excluded_companies: dict[str, Counter] = field(default_factory=dict)  # reason -> company -> emails
    personal_excerpts: list[str] = field(default_factory=list)  # excerpts left out as personal, for review


def week_of(day: date) -> date:
    return day - timedelta(days=day.weekday())


def _public_deal(d: Discount, subject: str, text: str, redactor: Redactor, personal: list[str]) -> PublicDeal:
    pattern = matcher(d.raw_text)
    ctx = context_around(text, pattern, d.items)
    if ctx and looks_personal(f"{ctx.before}{ctx.match}{ctx.after}"):
        personal.append(f"{ctx.before}{ctx.match}{ctx.after}")
        ctx = None  # reads like a form or receipt: leave the excerpt out
    if ctx:
        ctx = Context(redactor.redact(ctx.before, whole=False), ctx.match, redactor.redact(ctx.after, whole=False))
    return PublicDeal(
        kind=d.kind, raw_text=d.raw_text, value=d.value, is_up_to=d.is_up_to, scope=d.scope,
        items=redactor.redact(d.items) or None, in_subject=bool(pattern.search(subject)), context=ctx,
        categories=list(d.categories), conditions=list(d.conditions),
    )


def build_snapshot(emails: Iterable[tuple[Email, list[Discount]]], rules: PublishRules,
                   redactor: Redactor, tz: tzinfo, tz_name: str) -> Snapshot:
    """The public view of the emails, oldest first."""
    excluded: dict[str, Counter] = defaultdict(Counter)
    published: dict[str, list[PublicEmail]] = defaultdict(list)
    names: dict[str, Counter] = defaultdict(Counter)
    personal: list[str] = []

    for email, discounts in emails:
        company = company_id(email.sender_email)
        reason = rules.exclusion(email, company)
        deals = [d for d in discounts if d.kind not in PUBLIC_KINDS_EXCLUDE]
        if reason is None and not deals:
            reason = ONLY_CODES
        if reason:
            excluded[reason][company] += 1
            continue

        subject = email.subject or ""
        # Excerpts come from the body, or the preview text when there's no body.
        text = clean_for_context(email.body_text) or clean_for_context(email.snippet)
        local = email.received_at.astimezone(tz).date()
        published[company].append(PublicEmail(
            company_id=company, received_at=email.received_at, local_date=local, week=week_of(local),
            subject=redactor.redact(subject) or "",
            deals=[_public_deal(d, subject, text, redactor, personal) for d in deals],
        ))
        # Cleaned before counting, so "Sephora Sale" and "Sephora Cyber Week" count as "Sephora".
        names[company][display_name(email.sender_name or "") or company] += 1

    too_few = TOO_FEW.format(rules.min_emails)
    companies, kept = [], []
    for company, items in published.items():
        if len(items) < rules.min_emails:
            excluded[too_few][company] += len(items)
            continue
        # The cleaned display name used most often; on a tie, the first seen.
        name = redactor.redact(names[company].most_common(1)[0][0]) or company
        companies.append(PublicCompany(company, name, len(items)))
        kept += items

    companies.sort(key=lambda c: (-c.emails, c.name.lower()))
    kept.sort(key=lambda e: e.received_at)
    return Snapshot(
        companies=companies, emails=kept, timezone=tz_name,
        excluded_emails=Counter({reason: sum(c.values()) for reason, c in excluded.items()}),
        excluded_companies=dict(excluded),
        personal_excerpts=personal,
    )
