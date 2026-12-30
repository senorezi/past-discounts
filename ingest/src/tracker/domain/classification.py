"""Work out what a discount applies to: its scope, categories and the words it names.

A discount like "40% off tailored styles" is followed by the thing it applies
to. That phrase is read here and sorted into:

- scope: sitewide | sale | select | category | None (unknown)
- categories: keys from CATEGORIES ("tailored styles" -> apparel)
- items: the phrase itself, minus filler words ("tailored styles")

When an offer names nothing, the sender's usual category (SENDER_CATEGORIES)
is used instead, marked as method "sender" so it can be told apart. That
fallback is applied in detection.find_discounts.

These are rules, not a language model: to change what's detected, edit the
words and patterns here, then run `tracker reclassify`.
"""

import re
from dataclasses import dataclass, field

from tracker.domain.models import FROM_PHRASE, CategoryTag

# Category key -> words that put a phrase in that category. Word boundaries
# are added around the whole alternation, so plurals are spelled out.
CATEGORIES = {
    "apparel": r"tees?|t-shirts?|shirts?|dress(?:es)?|sweaters?|sweatshirts?|hoodies?|jeans|denim|pants"
               r"|chinos|trousers|shorts|jackets?|coats?|outerwear|suits?|suiting|blazers?|sport ?coats?"
               r"|tops|tanks?|bras?|bralettes?|panties|underwear|undies|lingerie|socks|pj['’]?s|pajamas"
               r"|sleepwear|loungewear|activewear|leggings|joggers|swim(?:wear)?|swimsuits?|cashmere|knits?"
               # Not "styles": home and shoe stores say "select styles" too.
               # Not "custom-tailored": that's closets at The Container Store.
               r"|knitwear|polos?|(?<!-)tailored|tailoring|clothing|apparel|fashion|basics|outfits|fleece|vests?"
               r"|skirts?|jerseys?|button[- ]downs?|merch",
    "shoes": r"shoes|sneakers|boots|sandals|slippers|loafers|heels|footwear|kicks",
    "accessories": r"bags?|handbags|backpacks?|totes?|wallets?|jewelry|jewellery|necklaces?|bracelets?"
                   r"|earrings|watch(?:es)?|straps|accessories|eyewear|glasses|sunglasses|frames|belts?"
                   r"|ties|hats?|beanies?|scarves|gloves|luggage|suitcases?",
    "beauty": r"beauty|makeup|cosmetics|skin ?care|fragrances?|perfumes?|colognes?|hair ?care|hair"
              r"|nails?|lipsticks?|sephora collection|bath & body|grooming",
    "home": r"furniture|rugs?|d[eé]cor|bedding|sheets|duvets?|comforters?|quilts?|pillows?|towels?|bath"
            r"|kitchen|kitchenware|cookware|bakeware|cutlery|knives|tabletop|dinnerware|glassware|lighting"
            r"|lamps?|outdoor|patio|mattress(?:es)?|sofas?|sectionals?|chairs?|tables?|storage|closets?"
            r"|elfa|organization|shades|blinds|curtains|candles|home|appliances|vacuums?|coolers?"
            r"|boxes|diffusers?",
    "kids": r"kids|kid's|baby|babies|toddlers?|girls|boys|children's|toys",
    "gifts": r"gifts?|stocking stuffers|flowers|bouquets?|blooms|roses|arrangements|chocolates?",
    "travel": r"fares?|flights?|airfare|rentals?|hotels?|cruises?|tours?|rides?|vacations?|stays?"
              r"|resorts?|getaways?|trips?|nights?|rooms?|base rates?",
    # Not "dining": in these emails it's usually dining tables and chairs.
    "food": r"food|meals?|groceries|grocery|wine|snacks|coffee|turkey|meat|produce|pizza"
            r"|restaurants?|drinks",
    "entertainment": r"tickets?|admission|events?|shows?|concerts?|experiences?|games|bowling|golf"
                     r"|passes|explorer pass|attractions?|museums?|aquarium|arcade|game play|ripley's",
    "pets": r"pets?|dogs?|cats?|vet|veterinary|pet supplies|greenies",
    "electronics": r"electronics|cameras?|laptops?|computers?|tvs?|headphones|tech|gadgets|phones?"
                   r"|printers?|speakers?",
    "health": r"vitamins|supplements|pharmacy|prescriptions?|health",
    "auto": r"car washe?s?|exterior wash|oil changes?|tires?|wheels|wheel alignment|alignments?"
            r"|inspection|emissions?|smog|detailing|auto",
    "services": r"subscriptions?|memberships?|plans?|courses?|classes|training|certifications?|exams?"
                r"|pest control|installation|streaming|massages?|spa|facials?|salon|micro-?needling"
                r"|injections?|laser|therapy|carpet cleaning|cleaning",
    "new": r"new (?:\w+ )?arrivals?|new styles|new collection|new season|just dropped|just in|newness",
}
_CATEGORY_RES = {key: re.compile(rf"\b(?:{words})\b", re.I) for key, words in CATEGORIES.items()}

# A sender's usual category, keyed by the last two parts of the sender's domain.
# Only stores that sell mostly one kind of thing are listed: department stores,
# deal sites and the like are left out on purpose.
# Never list a sender that publish.toml blocks or ignores: those stay out of the code.
SENDER_CATEGORIES = {
    # apparel
    "abercrombie.com": "apparel", "agjeans.com": "apparel", "agjeansoutlet.com": "apparel",
    "brooksbrothers.com": "apparel", "endclothing.com": "apparel", "fanatics.com": "apparel",
    "gap.com": "apparel", "hanes.com": "apparel", "jcrew.com": "apparel",
    "justwearcotton.com": "apparel", "madewell.com": "apparel", "marinelayer.com": "apparel",
    "menswearhouse.com": "apparel", "patagonia.com": "apparel", "romperjack.com": "apparel",
    "thenorthface.com": "apparel", "urbanoutfitters.com": "apparel",
    "victoriassecret.com": "apparel", "vspink.com": "apparel", "zealande.com": "apparel",
    # shoes
    "converse.com": "shoes", "ghbass.com": "shoes", "kyrgies.com": "shoes",
    "seavees.com": "shoes", "vans.com": "shoes",
    # accessories
    "delugs.com": "accessories", "strapsco.com": "accessories",
    # beauty
    "fragrancenet.com": "beauty", "oasisperfumesusa.com": "beauty", "sephora.com": "beauty",
    # home
    "aeraforhome.com": "home", "bedbathandbeyond.com": "home", "brooklinen.com": "home",
    "containerstore.com": "home", "crateandbarrel.com": "home", "emailworldmarket.com": "home",
    "igloocoolers.com": "home", "potterybarn.com": "home", "surlatable.com": "home",
    "theshadestore.com": "home", "westelm.com": "home", "zwilling.com": "home",
    # gifts
    "fromyouflowers.com": "gifts", "ftd.com": "gifts", "mixbook.com": "gifts",
    # travel
    "aa.com": "travel", "allegiant.com": "travel", "ba.com": "travel", "emeraldclub.com": "travel",
    "expedia.com": "travel", "flyfrontier.com": "travel",
    "hertz.com": "travel", "hilton.com": "travel", "lospoblanos.com": "travel",
    "mgmresorts.com": "travel", "resortpass.com": "travel",
    "roundhill.com": "travel", "royalcaribbeanmarketing.com": "travel",
    "singaporeair.com": "travel", "southwest.com": "travel",
    # food
    "boxedhalal.com": "food", "sprouts.com": "food", "wholefoodsmarket.com": "food",
    # entertainment
    "azboardwalk.com": "entertainment", "butterflywonderland.com": "entertainment",
    "feverup.com": "entertainment", "odyseaaquarium.com": "entertainment",
    "phoenixsymphony.org": "entertainment", "seatgeek.com": "entertainment",
    # pets
    "petlibro.com": "pets",
    # electronics
    "adorama.com": "electronics", "gopro.com": "electronics",
    # health
    "hihealth.com": "health",
    # services
    "americansailing.com": "services", "fubo.tv": "services",
    # auto
    "discounttire-email.com": "auto", "discounttire.com": "auto",
}

# Scope words. Checked in this order; the first that matches wins.
SITEWIDE = re.compile(
    r"\b(?:site[- ]?wide|store[- ]?wide|everything|entire|all orders|purchases?|orders?"
    r"|all full[- ]price|(?:any )?one (?:full[- ]price )?item|(?:a )?single item)\b", re.I)
SALE = re.compile(r"\b(?:sale|clearance|markdowns?|already[- ]reduced|reduced|outlet)\b", re.I)
SELECT = re.compile(r"\bselect(?:ed)?\b", re.I)

# Looser versions for the text around a discount when its own phrase says
# nothing. Same rules the dashboard used to apply when showing a week.
CONTEXT_SITEWIDE = re.compile(
    r"\b(?:site[- ]?wide|store[- ]?wide|everything|entire (?:site|store|order|purchase|collection)"
    r"|all orders|your (?:entire )?(?:order|purchase)|all full[- ]price)\b", re.I)
CONTEXT_SELECT = re.compile(
    r"\b(?:select(?:ed)? (?:styles|items|products|merchandise|categories)|on select|exclusions apply)\b",
    re.I)
CONTEXT_CHARS = 150

# Reading the phrase after a discount: "40% off [almost all] tailored styles, ends tonight"
_PHRASE_CHARS = re.compile(r"[\w \t'’&,/\-]*")
_LEAD = re.compile(r"^[\s*:\-–—]*")
_FILLER = re.compile(
    r"^(?:(?:on|all|almost|nearly|your|select|selected|our|the|most|these|tons of|thousands of"
    r"|any|every|just|of|in|a|an|full[- ]price|regular[- ]price|already|includ(?:ing|es))\s+)+", re.I)
_STOP = re.compile(
    r"\s[-–—]\s|\s\d|\$|\b(?:plus|ends?|ending|for|when|with|now|today|tonight|tomorrow|starts?"
    r"|starting|in[- ]stores?|online|at|is|are|during|thru|through|until|till|this|from|code|use"
    r"|using|only|by|via|w/|in[- ]app|and get|excludes?|exclusions|while|if|or more|limited|makes?"
    r"|too|it's|reg|orig|msrp|original prices?|regular prices?|retail|comparable value|list price)\b",
    re.I)
_TRAILING = re.compile(r"(?:[\s,&+/\-]|(?<![\w-])(?:and|or|more|much more|so much more|with|for|from|of|as|at|the|a|an)(?![\w-]))+$", re.I)
_SPLIT = re.compile(r"\s*(?:,|&|\+|/|\band\b|\bor\b)\s*", re.I)
# Before a discount: "gifts up to 60% off", "Classics at 30% off"
_BEFORE = re.compile(r"([A-Za-z][\w'’&\- ]{1,40}?)\s+(?:are |is |now |at |all |from |starting at )?$")
MAX_ITEMS = 60
MAX_RUN = 6  # words in a row with no comma or "&": more is a menu or a sentence, not a name
# Where a name turns into a sentence: "shirts [you'll wear on repeat]", "rugs [in every shade]".
_SENTENCE = re.compile(
    r"\s*(?<![\w-])(?:(?:you|we|they|she|he|it|i)(?:['’](?:ll|ve|re|d|s|m))?|that(?:['’]s)?|which|who|because|before|after"
    r"|so|as|if|won['’]t|don['’]t|can|will|has|have|in|on|of (?:the|your|our|a|equal|us)|to|up to|get|shop|join|call"
    r"|learn|view|enjoy|register|enter|sign|coupons?|offers?|valid|appl(?:y|ies|ied)|automatically|totall?ing"
    r"|combinable|cannot|not|labeled|marked|already|won|starting|based|when|while|image|members? (?:save|earn)|even|both|built|online|just|ahead|instead|expires?|app[- ](?:exclusive|only)"
    r"|exclusively|upgrade|refresh|visit|explore|redeem|discover|treat|click|save|give|find|stock|fill|support|spread"
    r"|the right time|the crew|won['’]t|continues?|happening|(?:&|and) (?:so )?(?:much )?more)(?![\w-]).*",
    re.I)
# Words that name nothing by themselves. A phrase of only these leaves it to the scope to say
# what's on sale: "sitewide", "your entire order", "sale styles", "purchase of".
_EMPTY = frozenset("""
    a all an and any at by everything entire else for from full in it items item's just merchandise more most
    of off on or order orders our over plus price priced prices products purchase purchases regular regularly
    sale site site-wide specially sitewide store store-wide storewide style styles the this to up us website with your
""".split())
# Fine in a longer name ("summer styles", "best sellers"), but nothing alone.
_NOT_ALONE = frozenset("best closet click friday holiday must-have new one perfect score select seasonal spring summer"
                       " fall top winter bar finds group how live maybe past place rest some st wear what women's men's women men brands favorites picks ones".split())
_NOT_ITEMS = re.compile(r"\bshipping\b|\bpolicy\b|utm_|https?|\bvips?\b|\bapp\b|\b(?:web)?site\b", re.I)
_WORD = re.compile(r"[\w'’\-]+")
_WORDY = re.compile(r"[^\W\d_]{2}")  # starts with two letters: "1" or "-" isn't a description
# Phrases that start like this are leftovers of the sentence, not what's on sale
# ("50% off sign up", "20% off instantly", "30% off https", "15% off applied at checkout").
_JUNK = re.compile(
    r"^(?:sign|https?|instantly|off|source|view|going|next|buy|shop|to|expires|direct|inside|choice"
    r"|applied|right|picks?|day|coupons?|deals?|savings|total|discount|items?|products|app|lines"
    r"|multiple|when|bundles applied|before|first|five|along|across|too|reasons|hours"
    r"|lowest prices|free|but|let['’]?s|guaranteed|ready|selling|like|keep|with|and(?=[A-Z]|\b)|extra|plan|benefits"
    r"|don['’]t|bring|take|new location|flash|here|only|use|see|start|for)\b", re.I)


def sender_category(sender_email):
    domain = sender_email.rsplit("@", 1)[-1].lower()
    return SENDER_CATEGORIES.get(".".join(domain.split(".")[-2:]))


def clean_items(phrase):
    """What's on sale, as a short name, or None when the phrase doesn't give one.

    "shirts you'll wear on repeat" -> "shirts"; "order applied", "sale styles" -> None.
    """
    cut = _FILLER.sub("", re.sub(r"^(?:[\s&,/+\-]|(?:and|or)\s)+", "", phrase, flags=re.I) + " ").strip()
    cut = _trim(_SENTENCE.sub("", cut))
    cut = re.sub(r"(?<=[a-z]{3})\d$", "", cut)  # a footnote mark: "car rentals2"
    if len(cut) > MAX_ITEMS:  # back to the last whole part of the list
        cut = cut[:MAX_ITEMS + 1]
        cut = _trim(cut[:max(cut.rfind(","), cut.rfind(" & "), cut.rfind(" and "), 0)])
    parts = _SPLIT.split(cut)
    if not _WORDY.match(cut) or _JUNK.match(cut) or _NOT_ITEMS.search(cut) or _is_empty(parts[0]):
        return None
    if cut.lower().replace("’", "'") in _NOT_ALONE:
        return None
    if any(len(part.split()) > MAX_RUN for part in parts):
        return None
    if _is_empty(parts[-1]):  # "favorites, and everything" -> "favorites"
        cut = _trim(cut[:cut.rfind(parts[-1])])
    return cut


def _trim(phrase):
    return _TRAILING.sub("", phrase.strip()).strip()


def _is_empty(phrase):
    return all(w in _EMPTY for w in _WORD.findall(phrase.lower()))


def categories_in(phrase):
    """Category keys named in a phrase, in CATEGORIES order."""
    if not phrase:
        return []
    parts = [p for p in _SPLIT.split(phrase) if p] + [phrase]
    return [key for key, rx in _CATEGORY_RES.items() if any(rx.search(p) for p in parts)]


def phrase_after(text, end):
    """The words after a discount, up to punctuation or a word like "ends" or "plus".

    Returns (full, items): full keeps leading filler ("select", "your") because
    it tells the scope; items has it removed.
    """
    tail = text[end:end + 120]
    tail = tail[_LEAD.match(tail).end():]
    full = _PHRASE_CHARS.match(tail).group(0)
    stop = _STOP.search(full)
    if stop:
        full = full[:stop.start()]
    full = _TRAILING.sub("", full.strip()).strip()
    return full, clean_items(full)


def phrase_before(text, start):
    """The last few words before a discount, used only when they name a category."""
    head = text[max(0, start - 60):start]
    head = re.split(r"[\n.!?:;|()\[\]\"“”*]", head)[-1]
    m = _BEFORE.search(head)
    if not m:
        return None
    words = _trim(m.group(1)).split()[-3:]  # "Living Room Seating - Up to 60% off"
    phrase = " ".join(words)
    phrase = clean_items(re.sub(r"^(?:shop|save on)\s+", "", phrase, flags=re.I))  # a link: "Shop Rugs"
    return phrase if categories_in(phrase) else None


def context_around(text, start, end):
    """The line containing a match, at most CONTEXT_CHARS on each side."""
    line_start = text.rfind("\n", 0, start) + 1
    line_end = text.find("\n", end)
    line_end = len(text) if line_end == -1 else line_end
    return text[max(line_start, start - CONTEXT_CHARS):min(line_end, end + CONTEXT_CHARS)]


@dataclass(frozen=True)
class Description:
    """What a discount applies to."""

    scope: str | None = None
    items: str | None = None
    categories: list[CategoryTag] = field(default_factory=list)


def describe(text, start, end, subject="") -> Description:
    """Scope, items and categories for the discount at text[start:end]."""
    full, items = phrase_after(text, end)
    if not items and not (SITEWIDE.search(full) or SALE.search(full)):
        items = phrase_before(text, start)
    categories = categories_in(items)

    if full and SITEWIDE.search(full):
        scope = "sitewide"
    elif full and SALE.search(full):
        scope = "sale"
    elif full and SELECT.search(full):
        scope = "select"
    elif categories:
        scope = "category"
    else:
        nearby = f"{context_around(text, start, end)} {subject}"
        scope = ("sitewide" if CONTEXT_SITEWIDE.search(nearby)
                 else "select" if CONTEXT_SELECT.search(nearby) else None)

    return Description(scope=scope, items=items,
                       categories=[CategoryTag(key, FROM_PHRASE) for key in categories])
