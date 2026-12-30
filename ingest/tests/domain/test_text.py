import json

from tracker.domain.text import alt_texts, clean_text, extract_html_extras, extract_text


def test_clean_text_decodes_codes_and_drops_invisible_padding():
    assert clean_text("Save&nbsp;30%&zwnj;&#847; ‌͏ today") == "Save 30% today"
    assert clean_text("a\n\n\n b") == "a\n b"
    assert clean_text(None) is None
    assert clean_text("") == ""


def test_extract_text_prefers_plain_parts():
    assert extract_text(["plain body"], ["<p>html body</p>"]) == "plain body"
    assert extract_text([], ["<style>x{}</style><p>30% off</p>"]) == "30% off"


def test_html_extras_keeps_alt_text_and_ld_json():
    html = ('<img alt="40% off  tailored styles"><img alt="40% OFF TAILORED STYLES"><img alt=" ">'
            '<script type="application/ld+json">{"@type": "Offer"}</script>')
    extras = extract_html_extras([html])
    assert json.loads(extras) == {"alt": ["40% off tailored styles"], "ld_json": [{"@type": "Offer"}]}
    assert alt_texts(extras) == ["40% off tailored styles"]


def test_html_extras_is_none_without_anything_to_keep():
    assert extract_html_extras(["<p>no images</p>"]) is None
    assert alt_texts(None) == []
