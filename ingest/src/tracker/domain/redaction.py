"""Removing personal details from text before it's published.

Marketing emails greet the recipient by name ("Jane, take 30% off", "Dear
Mr. Smith,") and print member numbers ("Member number: 12345678"). The
website must show neither. Rules, in order:

1. Phrases on the keep list ("Wendy's") are protected from the rules below,
   for names that are also brands.
2. Email addresses are removed.
3. Names and other private terms are removed, with a greeting or title in
   front of them ("Hi Jane, " goes entirely) and a possessive after them.
4. Card numbers, masked numbers ("****1234", "XXXX-1234", "ending in 1234")
   and runs of 6 or more digits are replaced with "•••". Prices, dates and
   phone numbers written with separators don't match.

Some text is personal as a whole: an excerpt that reads like a form or a
receipt ("intended for: Name: … Address: …", "Payment Method … Credit Card").
looks_personal() finds those, so they're left out instead of redacted.
"""

import re
from collections import Counter
from collections.abc import Iterable

MASK = "•••"

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_GREETING = r"(?:\b(?:hi|hey|hello|dear|congrats|congratulations|thanks|thank you|welcome|happy birthday)\b[ \t]*,?[ \t]*)?"
_TITLE = r"(?:\b(?:mr|mrs|ms|mx|dr|miss)\b\.?[ \t]*)?"
_NUMBERS = [
    ("card number", re.compile(r"\b(?:\d{4}[ -]){3}\d{4}\b")),
    ("masked number", re.compile(r"[*•]{2,}[ \t]?\d{2,}|\b[xX]{2,}[ \t-]?\d{4}\b")),
    ("ending in", re.compile(r"(?i)(?<=\bending in )\d{2,}|(?<=\bending with )\d{2,}")),
    ("long number", re.compile(r"(?<![\w$.,])#?\d{6,}(?![\w%]|[.,]\d)")),
]
# Text that reads like a form, a receipt or account details.
_PERSONAL = re.compile(
    r"(?i)\b(?:intended for|name\s*:|address\s*:|phone\s*:|e-?mail\s*:|payment method|(?:credit )?card (?:number|type|ending)"
    r"|billing (?:address|info)|shipping address|ship(?:ping)? to\s*:|order (?:number|#)|account number)")


def looks_personal(text: str) -> bool:
    return bool(_PERSONAL.search(text))


def _protect(text: str, keep: re.Pattern | None) -> tuple[str, list[str]]:
    """Swap keep-list phrases for placeholders the rules can't match."""
    kept: list[str] = []
    if keep is None:
        return text, kept

    def hold(m: re.Match) -> str:
        kept.append(m.group(0))
        return f"{chr(0xE100 + len(kept) - 1)}"

    return keep.sub(hold, text), kept


def _restore(text: str, kept: list[str]) -> str:
    return re.sub("(.)", lambda m: kept[ord(m.group(1)) - 0xE100], text)


def _alternatives(phrases: list[str]) -> str:
    return "|".join(r"\s+".join(re.escape(w) for w in p.split()) for p in phrases)


def _sorted_terms(terms: Iterable[str]) -> list[str]:
    return sorted({t.strip() for t in terms if t.strip()}, key=len, reverse=True)  # longest first


class Redactor:
    def __init__(self, terms: Iterable[str], keep: Iterable[str] = ()):
        self.terms = _sorted_terms(terms)
        self.keep = _sorted_terms(keep)
        self._names = self._keep = None
        if self.terms:
            self._names = re.compile(
                rf"{_GREETING}{_TITLE}\b(?:{_alternatives(self.terms)})\b(?:['’]s\b)?[ \t]*[,!:]?", re.I)
        if self.keep:
            self._keep = re.compile(rf"\b(?:{_alternatives(self.keep)})(?!\w)", re.I)
        self.counts: Counter = Counter()  # rule -> matches removed
        self.examples: list[tuple[str, str]] = []  # (before, after) for the review report

    def redact(self, text: str | None, whole: bool = True) -> str | None:
        """Text without personal details.

        whole: the text is a complete string (a subject), so punctuation left at
        its start is tidied and its first letter capitalized. Pass False for
        pieces of an excerpt.
        """
        if not text:
            return text
        result, kept = _protect(text, self._keep)
        result = self._sub("email address", _EMAIL, "", result)
        if self._names:
            result = self._sub("name", self._names, "", result)
        for rule, pattern in _NUMBERS:
            result = self._sub(rule, pattern, MASK, result)
        result = _restore(result, kept)
        if result == text:
            return text

        result = re.sub(r"[ \t]{2,}", " ", result)
        result = re.sub(r"[ \t]+([,.!?;:])", r"\1", result)
        result = re.sub(r",(?=\s*(?:[|.!?;:)]|$))", "", result)
        # Keep space at the edges only where the original had it (excerpt pieces join to the match).
        if not text[:1].isspace():
            result = result.lstrip()
        if not text[-1:].isspace():
            result = result.rstrip()
        if whole:
            result = re.sub(r"^[\s,.;:!|\-–—]+", "", result).strip()
            if result and text[:1].isupper() and result[:1].islower():
                result = result[0].upper() + result[1:]
        self.examples.append((text, result))
        return result

    def _sub(self, rule: str, pattern: re.Pattern, replacement: str, text: str) -> str:
        result, n = pattern.subn(replacement, text)
        self.counts[rule] += n
        return result


def find_leaks(text: str, terms: Iterable[str], keep: Iterable[str] = ()) -> list[str]:
    """Personal details still in published text, checked independently of Redactor.

    Looser matching than the redactor (no greetings, no special cases), so it
    can report things that are actually fine. A person reads the result.
    """
    for phrase in keep:
        text = re.sub(re.escape(phrase), " ", text, flags=re.I)
    found = [m.group(0) for m in _EMAIL.finditer(text)]
    found += [m.group(0) for m in re.finditer(r"(?<!\w)\d{6,}(?!\w)", text)]
    for term in terms:
        found += [m.group(0) for m in re.finditer(rf"\b{re.escape(term)}\b", text, re.I)]
    return found
