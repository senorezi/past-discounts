import base64
from datetime import datetime, timezone

import pytest
from googleapiclient.errors import HttpError
from httplib2 import Response

from tracker.infrastructure.gmail_source import RATE_LIMIT_WAITS, GmailMailSource, parse_message


def b64(text: str) -> str:
    return base64.urlsafe_b64encode(text.encode()).decode().rstrip("=")


MESSAGE = {
    "id": "18c0ffee",
    "internalDate": "1764781560123",  # 2025-12-03T17:06:00.123Z
    "labelIds": ["CATEGORY_PROMOTIONS", "UNREAD"],
    "snippet": "Plus&#39;s extra 25%&nbsp;off",
    "payload": {
        "headers": [{"name": "From", "value": "Brooks Brothers <Deals@Email.BrooksBrothers.com>"},
                    {"name": "Subject", "value": "40% off tailored styles"}],
        "mimeType": "multipart/alternative",
        "parts": [
            {"mimeType": "text/plain", "body": {"data": b64("Shop 40% off tailored styles")}},
            {"mimeType": "text/html", "body": {"data": b64('<img alt="40% off suits">')}},
        ],
    },
}


def test_parse_message():
    email = parse_message(MESSAGE)
    assert email.gmail_id == "18c0ffee"
    assert (email.sender_name, email.sender_email) == ("Brooks Brothers", "deals@email.brooksbrothers.com")
    assert email.subject == "40% off tailored styles"
    assert email.snippet == "Plus's extra 25% off"
    assert email.body_text == "Shop 40% off tailored styles"
    assert email.html_extras == '{"alt": ["40% off suits"]}'
    assert email.received_at == datetime(2025, 12, 3, 17, 6, tzinfo=timezone.utc)
    assert email.is_promotion is True


def test_parse_message_without_labels_or_name():
    msg = {**MESSAGE, "payload": {**MESSAGE["payload"], "headers": [{"name": "From", "value": "a@b.com"}]}}
    del msg["labelIds"]
    email = parse_message(msg)
    assert (email.sender_name, email.is_promotion) == ("a@b.com", None)


class FlakyRequest:
    def __init__(self, failures: int, status=403, reason="rateLimitExceeded"):
        self.failures, self.status, self.reason = failures, status, reason

    def execute(self, num_retries):
        if self.failures:
            self.failures -= 1
            raise HttpError(Response({"status": self.status}), f'{{"error": {{"message": "{self.reason}"}}}}'.encode())
        return {"ok": True}


def test_waits_out_rate_limits():
    sleeps = []
    source = GmailMailSource(service=None, sleep=sleeps.append)
    assert source._execute(FlakyRequest(failures=2)) == {"ok": True}
    assert sleeps == [60, 60]


def test_gives_up_after_too_many_waits_and_on_other_errors():
    source = GmailMailSource(service=None, sleep=lambda s: None)
    with pytest.raises(HttpError):
        source._execute(FlakyRequest(failures=RATE_LIMIT_WAITS + 1))
    with pytest.raises(HttpError):
        source._execute(FlakyRequest(failures=1, status=404, reason="notFound"))
