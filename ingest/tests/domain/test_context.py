import re

from tracker.domain.company import company_id
from tracker.domain.context import CONTEXT_CHARS, Context, clean_for_context, context_around, matcher


def test_company_id():
    assert company_id("deals@email.BrooksBrothers.com") == "brooksbrothers.com"
    assert company_id("x@mail.argos.co.uk") == "argos.co.uk"
    assert company_id("x@shop.example.de") == "example.de"


def test_clean_for_context_drops_links_tags_and_line_breaks():
    text = "Women (https://www.macys.com/x?y=1)\n<b>30% off</b> ( ) today"
    assert clean_for_context(text) == "Women 30% off today"
    assert clean_for_context(None) == ""


def test_matcher_ignores_spacing_and_case():
    assert matcher("Up to 60% off").search("UP  TO 60%\noff")
    assert matcher("$25* off").search("save $25* off")  # regex characters are escaped


def test_context_is_the_sentence_around_the_match():
    text = "Welcome back. Take 30% off tees, shorts & more! Ends Sunday."
    assert context_around(text, matcher("30% off")) == Context("Take ", "30% off", " tees, shorts & more!")


def test_context_is_capped_at_whole_words_with_ellipses():
    words = " ".join(["word"] * 60)
    ctx = context_around(f"{words} 30% off {words}", matcher("30% off"))
    assert ctx.before.startswith("…word") and ctx.after.endswith("word…")
    assert len(ctx.before) <= CONTEXT_CHARS + 1 and len(ctx.after) <= CONTEXT_CHARS + 1


def test_no_context_without_a_match():
    assert context_around("nothing here", matcher("30% off")) is None
