"""The sentence around a discount, shown on the website as an excerpt.

Ported from the dashboard (web/lib/db.ts cleanText, matcher, contextAround),
so the excerpts are built once when publishing instead of on every request.
"""

import re
from dataclasses import dataclass

CONTEXT_CHARS = 150
NAME_WITHIN = 30  # characters allowed between a discount and what it's on ("40% off select women's shoes")

# Link targets that plain-text emails print inline, e.g. "Women (https://www.macys.com/...)".
_URL = re.compile(r"[(<\[]?https?://[^\s)>\]]+[)>\]]?")
# HTML tags that leaked into plain-text parts, and the empty "( )" left where image links were.
_LEFTOVER_TAGS = re.compile(r"</?[a-z][^>]*>", re.I)
_EMPTY_PARENS = re.compile(r"\(\s*\)")
_SENTENCE_END = re.compile(r"[.!?](\s|$)")


@dataclass(frozen=True)
class Context:
    before: str
    match: str
    after: str


def clean_for_context(text: str | None) -> str:
    """Email text without links, leftover tags and line breaks."""
    text = _URL.sub(" ", text or "")
    text = _LEFTOVER_TAGS.sub(" ", text)
    text = _EMPTY_PARENS.sub(" ", text)
    return re.sub(r"\s+", " ", text).strip()


def matcher(raw_text: str) -> re.Pattern:
    """Finds a discount's text again, whatever the spacing: "30%  off" matches "30% off"."""
    return re.compile(r"\s+".join(re.escape(w) for w in raw_text.split()), re.I)


def _last_index(text: str, needle: str, at_or_before: int) -> int:
    """JavaScript's lastIndexOf: the last occurrence starting at or before an index, or -1."""
    return text.rfind(needle, 0, max(at_or_before, 0) + len(needle))


def _mention(text: str, pattern: re.Pattern, items: str | None) -> re.Match | None:
    """The match that's about these items, when the text has the same discount on several things. Else the first."""
    matches = list(pattern.finditer(text))
    if items and len(matches) > 1:
        name = matcher(items)
        for m in matches:
            # Up to the next mention, so a name is never read as belonging to the one before it.
            following = pattern.search(text, m.end())
            stop = min(m.end() + len(items) + NAME_WITHIN, following.start() if following else len(text))
            if name.search(text, m.end(), stop):
                return m
    return matches[0] if matches else None


def context_around(text: str, pattern: re.Pattern, items: str | None = None) -> Context | None:
    """The sentence containing the discount, at most CONTEXT_CHARS on each side.

    With several matches, it's the one followed by `items`, or the first.
    """
    m = _mention(text, pattern, items)
    if not m:
        return None
    start, end = m.start(), m.end()

    begin = max(0, start - CONTEXT_CHARS)
    sentence_start = max(_last_index(text, ". ", start - 1), _last_index(text, "! ", start - 1),
                         _last_index(text, "? ", start - 1))
    if sentence_start != -1 and sentence_start + 2 > begin:
        begin = sentence_start + 2

    stop = min(len(text), end + CONTEXT_CHARS)
    next_end = _SENTENCE_END.search(text, end)
    if next_end and next_end.start() + 1 < stop:
        stop = next_end.start() + 1

    # A window cut by the character cap is snapped to whole words and gets an ellipsis.
    cut_before = begin > 0 and begin == start - CONTEXT_CHARS
    if cut_before and not text[begin - 1].isspace():
        space = text.find(" ", begin)
        if space != -1 and space < start:
            begin = space + 1
    cut_after = stop < len(text) and stop == end + CONTEXT_CHARS
    if cut_after and not text[stop].isspace():
        space = _last_index(text, " ", stop)
        if space > end:
            stop = space

    return Context(
        before=("…" if cut_before else "") + text[begin:start].lstrip(),
        match=m.group(0),
        after=text[end:stop].rstrip() + ("…" if cut_after else ""),
    )
