"""One company per sender domain, and the name to show for it."""

import re

TWO_PART_SUFFIXES = {"co", "com", "org", "net", "ac", "gov", "edu"}


def company_id(sender_email: str) -> str:
    """'deals@email.brooksbrothers.com' -> 'brooksbrothers.com'; 'x@mail.argos.co.uk' -> 'argos.co.uk'."""
    host = sender_email.rsplit("@", 1)[-1].lower()
    parts = host.split(".")
    keep = 3 if len(parts) >= 3 and len(parts[-1]) == 2 and parts[-2] in TWO_PART_SUFFIXES else 2
    return ".".join(parts[-keep:])


# Sales and events stores put in their sender name for a while: "West Elm Sale",
# "Gap Cyber Monday", "Black Friday at Sur La Table". Optionally "Early" or "Pre" in front.
_EVENT = (r"(?:(?:early|pre)[ -])?"
          r"(?:black friday|cyber monday|cyber week|cyber sale|sale|new arrivals|savings event|daily deals)")

# A person (or an event) writing on the store's behalf: "Emily from Fever", "Tim at Roame",
# "Natalie @ SeatGeek", "Ken & Pei from Delugs". Up to 4 words before from/at/@.
_SENDER_FOR = re.compile(r"^[\w.'’&]+(?: [\w.'’&]+){0,3} (?:from|at|@) (?P<store>.+)$", re.IGNORECASE)
# "Alexandre - CEO of ZEALANDE"
_TITLE_OF = re.compile(r"^.+? [-–—] (?:ceo|founder|co-founder)(?: & [\w-]+)? of (?P<store>.+)$", re.IGNORECASE)
# "Team Delugs", "The Delugs Team"
_TEAM = re.compile(r"^(?:team (?P<a>.+)|the (?P<b>.+) team)$", re.IGNORECASE)
# "QVO Tactical, LLC"
_LEGAL = re.compile(r",?\s+(?:llc|inc\.?|ltd\.?)$", re.IGNORECASE)
# At the end of the name, or the whole name ("Early Black Friday" empties out and is kept as it was).
_EVENT_AFTER = re.compile(rf"(?:^|\s+){_EVENT}$", re.IGNORECASE)


def display_name(sender_name: str) -> str:
    """The store's name from one sender name, without the person, event or sale words around it.

    'Emily from Fever' -> 'Fever'; 'Black Friday at Sur La Table' -> 'Sur La Table';
    'West Elm Sale' -> 'West Elm'; 'Team Delugs' -> 'Delugs'; 'QVO Tactical, LLC' -> 'QVO Tactical'.
    Capitals are left alone (PINK, END. and GOAT are the brands' own). A name the rules
    would empty ('Early Black Friday') is returned as it was.
    """
    original = sender_name.strip()
    name = original
    for rule in (_TITLE_OF, _SENDER_FOR):
        m = rule.match(name)
        if m:
            name = m.group("store")
            break
    m = _TEAM.match(name)
    if m:
        name = m.group("a") or m.group("b")
    name = _LEGAL.sub("", name)
    while (shorter := _EVENT_AFTER.sub("", name)) != name:
        name = shorter
    return name.strip() or original
