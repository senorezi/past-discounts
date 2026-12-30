"""Reading discount emails from Gmail (implements MailSource)."""

import base64
import logging
import time
from collections.abc import Callable
from datetime import datetime, timezone
from email.utils import parseaddr

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from tracker.domain.models import Email
from tracker.domain.text import clean_text, extract_html_extras, extract_text

log = logging.getLogger(__name__)

# Emails that are promotions, or whose subject looks like a deal.
SEARCH_TERMS = (
    'category:promotions OR subject:(discount OR sale OR "% off" OR coupon '
    'OR "promo code" OR deal OR offer OR savings OR clearance)'
)
PROMOTIONS = "category:promotions"
PROMOTIONS_LABEL = "CATEGORY_PROMOTIONS"
PAGE_SIZE = 500
RETRIES = 2  # quick retries for transient server errors
RATE_LIMIT_PAUSE = 60  # Gmail's quota is per minute, so wait out a full minute
RATE_LIMIT_WAITS = 10  # consecutive waits before giving up


def build_service(credentials: Credentials):
    return build("gmail", "v1", credentials=credentials)


class GmailMailSource:
    def __init__(self, service, sleep: Callable[[float], None] = time.sleep):
        self._service = service
        self._sleep = sleep

    def list_ids(self, since: datetime, limit: int | None) -> list[str]:
        return self._list(f"after:{int(since.timestamp())} ({SEARCH_TERMS})", limit)

    def list_promotion_ids(self, since: datetime) -> set[str]:
        return set(self._list(f"after:{int(since.timestamp())} {PROMOTIONS}", None))

    def fetch(self, message_id: str) -> Email:
        msg = self._execute(self._service.users().messages().get(userId="me", id=message_id, format="full"))
        return parse_message(msg)

    def _list(self, query: str, limit: int | None) -> list[str]:
        ids, page_token = [], None
        while limit is None or len(ids) < limit:
            resp = self._execute(self._service.users().messages().list(
                userId="me", q=query, pageToken=page_token, maxResults=PAGE_SIZE
            ))
            ids += [m["id"] for m in resp.get("messages", [])]
            page_token = resp.get("nextPageToken")
            if not page_token:
                break
        return ids if limit is None else ids[:limit]

    def _execute(self, request):
        """Run a Gmail API request, waiting out per-minute quota limits instead of failing."""
        for attempt in range(RATE_LIMIT_WAITS + 1):
            try:
                return request.execute(num_retries=RETRIES)
            except HttpError as err:
                rate_limited = err.resp.status in (403, 429) and "ateLimitExceeded" in str(err)
                if not rate_limited or attempt == RATE_LIMIT_WAITS:
                    raise
                log.warning(f"  Gmail rate limit reached; waiting {RATE_LIMIT_PAUSE}s...")
                self._sleep(RATE_LIMIT_PAUSE)


def _decode_part(data: str) -> str:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4)).decode("utf-8", "replace")


def _body_parts(payload) -> tuple[list[str], list[str]]:
    """The message's decoded text/plain parts and text/html parts."""
    plain, rich = [], []

    def walk(part):
        mime = part.get("mimeType", "")
        data = part.get("body", {}).get("data")
        if data and mime == "text/plain":
            plain.append(_decode_part(data))
        elif data and mime == "text/html":
            rich.append(_decode_part(data))
        for sub in part.get("parts", []):
            walk(sub)

    walk(payload)
    return plain, rich


def parse_message(msg: dict) -> Email:
    """Turn a Gmail API message (format=full) into an Email."""
    headers = {h["name"].lower(): h["value"] for h in msg["payload"].get("headers", [])}
    name, address = parseaddr(headers.get("from", ""))
    plain, rich = _body_parts(msg["payload"])
    labels = msg.get("labelIds")
    return Email(
        gmail_id=msg["id"],
        sender_name=name or address,
        sender_email=address.lower(),
        subject=headers.get("subject", ""),
        snippet=clean_text(msg.get("snippet", "")),
        body_text=extract_text(plain, rich),
        html_extras=extract_html_extras(rich),
        # Stored to the second, like received_at in the database.
        received_at=datetime.fromtimestamp(int(msg["internalDate"]) // 1000, tz=timezone.utc),
        is_promotion=None if labels is None else PROMOTIONS_LABEL in labels,
    )
