"""What a shopper has to do to get a discount: use a code, open a store card, buy two...

These are rules, not a language model. Each one needs its wording right next to
the discount, with no other offer, price or sentence end in between: "20% off
with code SAVE" has a condition; "20% off. Free shipping with code SAVE" doesn't.
A missed condition is better than a wrong one.
"""

import re

CODE = "code"
STORE_CARD = "store_card"
SIGN_UP = "sign_up"
FIRST_ORDER = "first_order"
MEMBERS = "members"
APP = "app"
BOGO = "bogo"
MULTI_BUY = "multi_buy"
MIN_SPEND = "min_spend"

BEFORE_CHARS, AFTER_CHARS = 80, 110

# Where another offer or sentence begins, so nothing past it describes this discount.
# A "+" starts one only when it isn't part of a number ("$250+ purchase").
_NEXT = re.compile(r"[.!?|](?=\s|$)|\d\s?%|\bplus\b|(?<!\d)\+(?=\s)|\bfree\b|\bshipping\b|\bearn\b|\bdownload\b", re.I)

_NUMBER = r"(?:[2-9]|1\d|two|three|four|five|six)"
_CARD = r"(?:credit card|cardmembers?|cardholders?)"

# key -> (wording that ends right before the discount, wording that follows it)
_RULES = {
    CODE: (
        r"\b(?:(?i:code):?|(?i:promocode):?)\s+[\"“']?(?=[A-Z0-9•-]*[A-Z•])[A-Z0-9•-]{3,20}[\"”']?\b[^\d$]{0,40}$",
        r"^[^$]{0,60}?\b(?i:(?:with|use|using|enter|w/)\s*(?:the\s|promo\s|coupon\s|discount\s)*code|(?:promo |coupon )?code\s*:)",
    ),
    STORE_CARD: (
        rf"(?i)\b(?:open|with|using|for)\b[^$]{{0,40}}\b{_CARD}\b[^$]{{0,25}}$|\bcardmembers?,?\s*$",
        rf"(?i)^[^$]{{0,70}}?\b(?:when approved|(?:with|using|on|for)\s[^$]{{0,40}}\b{_CARD})\b",
    ),
    SIGN_UP: (
        r"(?i)\b(?:sign[- ]?up|subscribe|text \w+ to \d+)\b[^$]{0,45}$",
        r"(?i)^[^$]{0,60}?\b(?:when|if|for|by)\s(?:you\s)?(?:sign|subscrib|opt|register)\w*[- ]?(?:up|in)?\b",
    ),
    FIRST_ORDER: (
        r"(?i)\bfirst (?:order|purchase|box)\b[\s:,*–—-]*$",
        r"(?i)^[\s*:]*(?:on\s|off\s)?(?:your\s|the\s|a\s|their\s)?first (?:\w+ )?(?:order|purchase|box|month|strap|autoship)\b",
    ),
    MEMBERS: (
        r"(?i)\bmembers?\b(?:[\s:,*–—-]|exclusive|only|price|take|save|get|enjoy|receive|shop|an?)*$",
        r"(?i)^[^$]{0,45}?\b(?:for|by)\s(?:[\w'’]+\s){0,4}(?:members|insiders)\b",
    ),
    APP: (
        r"(?i)\b(?:app[- ](?:exclusive|only)|(?:in|on) the app)\b[\s:,*–—-]*$",
        r"(?i)^[^$]{0,50}?\b(?:(?:in|on|via|through|using) (?:the|our)(?: [\w.&'’]+){0,3} app|in[- ]app|app[- ](?:exclusive|only))\b",
    ),
    BOGO: (
        r"(?i)(?:\bbuy (?:one|1|any(?! \d))\b[^$]{0,40}\bget\b[^$]{0,25}|\bbogo[\s:*–—-]*)$",
        r"(?i)^[\s*]*(?:on )?(?:the |your |a )?(?:second|2nd) (?:item|pair|one|style)\b",
    ),
    MULTI_BUY: (
        rf"(?i)\b(?:buy|pick|book|order|purchase)\s+(?:any\s+)?{_NUMBER}\b\+?[^$]{{0,35}}$",
        rf"(?i)^[\s*]*(?:on\s|when you (?:buy|purchase|order|book)\s)?(?:any\s)?{_NUMBER}(?:\+|\sor more\b)"
        rf"|^[^$]{{0,30}}?\bwhen you (?:buy|purchase|order|book) (?:any )?{_NUMBER}\b",
    ),
    MIN_SPEND: (
        r"(?i)\bspend \$\d[\d,]*\+?[^$\d]{0,25}$",
        r"(?i)^[^$]{0,30}?\$\d[\d,]*(?:\.\d\d)?(?:\s?\+|\sor more\b|\spurchase\b)|^[^$]{0,40}?\bwhen you spend\b",
    ),
}
_COMPILED = {key: (re.compile(before), re.compile(after)) for key, (before, after) in _RULES.items()}
CONDITIONS = tuple(_COMPILED)

# "No code needed" is the opposite of a condition.
_NO_CODE = re.compile(r"\bno (?:promo |coupon )?codes? (?:needed|required|necessary)\b", re.I)


def conditions_at(text: str, start: int, end: int) -> list[str]:
    """The conditions on the discount at text[start:end], as keys in CONDITIONS order."""
    before = text[max(0, start - BEFORE_CHARS):start].replace("\n", " ")
    after = text[end:end + AFTER_CHARS].replace("\n", " ")
    edges = [m.end() for m in _NEXT.finditer(before)]
    before = before[edges[-1]:] if edges else before
    cut = _NEXT.search(after)
    if cut:
        after = after[:cut.start()]
    found = [key for key, (rx_before, rx_after) in _COMPILED.items()
             if rx_before.search(before) or rx_after.search(after)]
    if CODE in found and _NO_CODE.search(f"{before} {after}"):
        found.remove(CODE)
    if BOGO in found and MULTI_BUY in found:
        found.remove(MULTI_BUY)
    return found


# A line many emails end with ("Sign up for texts, get 25% off"). When the same number is
# also mentioned without it, that's the email's real offer.
_EVERY_MENTION = {STORE_CARD, SIGN_UP}


def combine(mentions: list[list[str]]) -> list[str]:
    """The conditions of a discount from its mentions in an email, first one first.

    The first mention decides. A code can come from any: subjects rarely give it.
    """
    def holds(key: str) -> bool:
        having = [key in m for m in mentions]
        return any(having) if key == CODE else all(having) if key in _EVERY_MENTION else having[0]

    return [key for key in CONDITIONS if holds(key)]
