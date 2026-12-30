"""Turning an email's parts into clean text."""

import html
import json
import re
from html.parser import HTMLParser

# Invisible characters marketing emails pad their preview text and body with.
INVISIBLE = re.compile(
    "[\xad͏؜ᅟᅠ឴឵᠎ -‏ - "
    " -⁯ㅤ﻿ﾠ]"
)


def clean_text(text):
    """Decode HTML character codes, drop invisible padding, and collapse whitespace.

    Plain-text parts often contain literal codes like "&zwnj;" and "&#847;", so
    they're decoded too, not only HTML. Safe to run on text that's already clean.
    Empty text and None are returned as they are.
    """
    if not text:
        return text
    text = INVISIBLE.sub(" ", html.unescape(text))
    return re.sub(r"[ \t\r\f\v\xa0]+", " ", re.sub(r"\n\s*\n+", "\n", text)).strip()


# A link in a plain-text body ("40% off (https://...)"), and the "()" left where an image link was.
_LINK = re.compile(r"[(<\[]?https?://[^\s)>\]]+[)>\]]?|\(\s*\)")


def without_links(text):
    """Text without web addresses, keeping its lines. They sit between an offer and what it's for."""
    return re.sub(r"[ \t]{2,}", " ", _LINK.sub(" ", text or ""))


def extract_text(plain: list[str], rich: list[str]) -> str:
    """The message body as plain text, preferring text/plain parts over HTML."""
    if plain:
        text = "\n".join(plain)
    else:
        text = "\n".join(rich)
        text = re.sub(r"(?is)<(script|style).*?</\1>", " ", text)
        text = re.sub(r"<[^>]+>", " ", text)
    return clean_text(text)


class _ExtrasParser(HTMLParser):
    """Collects image alt text and ld+json script blocks from an HTML part."""

    def __init__(self):
        super().__init__()
        self.alt, self.ld_json = [], []
        self._script = None  # text of the ld+json block being read

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "img" and attrs.get("alt"):
            self.alt.append(attrs["alt"])
        elif tag == "script" and (attrs.get("type") or "").lower() == "application/ld+json":
            self._script = []

    def handle_data(self, data):
        if self._script is not None:
            self._script.append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self._script is not None:
            self.ld_json.append("".join(self._script))
            self._script = None


def extract_html_extras(rich: list[str]) -> str | None:
    """Image alt text and ld+json blocks from HTML parts as a JSON string, or None.

    Image-only emails often put the offer in the alt text ("40% off tailored
    styles"), and ld+json blocks can hold schema.org offers with promo codes
    and end dates. Both are lost when the HTML is reduced to plain text.
    """
    parser = _ExtrasParser()
    for part in rich:
        try:
            parser.feed(part)
        except Exception:  # malformed HTML: keep whatever was read so far
            pass
    parser.close()

    alt, seen = [], set()
    for text in parser.alt:
        text = " ".join(text.split())
        if re.search(r"\w", text) and text.lower() not in seen:
            seen.add(text.lower())
            alt.append(text)

    ld_json = []
    for block in parser.ld_json:
        try:
            ld_json.append(json.loads(block))
        except ValueError:
            continue

    extras = {key: value for key, value in (("alt", alt), ("ld_json", ld_json)) if value}
    return json.dumps(extras, ensure_ascii=False) if extras else None


def alt_texts(html_extras: str | None) -> list[str]:
    """The image alt text saved in html_extras, as a list."""
    return json.loads(html_extras).get("alt", []) if html_extras else []
