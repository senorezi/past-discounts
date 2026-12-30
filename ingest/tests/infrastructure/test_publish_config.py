import pytest

from tracker.domain.publishing import PublishRules
from tracker.infrastructure.publish_config import PublishConfigError, load_ignore, load_publish_config


def test_publish_config(tmp_path):
    path = tmp_path / "publish.toml"
    with pytest.raises(PublishConfigError, match="Missing"):
        load_publish_config(path)

    assert load_ignore(path) == frozenset()  # fetching works without publish.toml

    path.write_text('redact = ["Jane"]\nkeep = ["Jane\'s Cafe"]\nblock = ["Bank.com"]\nmin_emails = 2\n'
                    'ignore = ["Dealsite.com"]\n', encoding="utf-8")
    config = load_publish_config(path)
    assert (config.redact, config.keep) == (["Jane"], ["Jane's Cafe"])
    assert config.rules == PublishRules(block=frozenset({"bank.com"}), min_emails=2,
                                        ignore=frozenset({"dealsite.com"}))
    assert load_ignore(path) == frozenset({"dealsite.com"})

    path.write_text('redakt = ["Jane"]\n', encoding="utf-8")
    with pytest.raises(PublishConfigError, match="unknown setting"):
        load_publish_config(path)
    path.write_text('redact = "Jane"\n', encoding="utf-8")
    with pytest.raises(PublishConfigError, match="list of strings"):
        load_publish_config(path)
