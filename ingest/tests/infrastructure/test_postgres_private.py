"""What only the Postgres repository does."""

import psycopg
import pytest

from tests.application.fakes import make_email
from tracker.application.ports import EmailUpdate
from tracker.domain.models import CategoryTag, Discount
from tracker.infrastructure.postgres import DatabaseError
from tracker.infrastructure.postgres_private import PostgresEmailRepository


@pytest.fixture
def repo(private_url):
    repo = PostgresEmailRepository(private_url)
    yield repo
    repo.close()


def test_removes_nul_characters_which_postgres_refuses(repo):
    # Otherwise one such email would stop every daily run at the same place.
    email = make_email("g1", "Sa\0le", sender_name="Sh\0op", snippet="a\0b", body_text="c\0d", html_extras="{\0}")
    discount = Discount(kind="percent_off", raw_text="40%\0 off", code="V\0IP", items="ru\0gs")
    email_id = repo.save(email, [discount])
    [(stored, [found])] = repo.emails_with_discounts()
    assert (stored.subject, stored.sender_name, stored.snippet, stored.body_text, stored.html_extras) == (
        "Sale", "Shop", "ab", "cd", "{}")
    assert (found.raw_text, found.code, found.items) == ("40% off", "VIP", "rugs")

    list(repo.apply_updates([EmailUpdate(email_id, [], "x\0", "y\0", True)]))
    assert repo.all_emails()[0].email.body_text == "y"


def test_a_failed_save_leaves_nothing(repo):
    with pytest.raises(psycopg.errors.CheckViolation):
        repo.save(make_email("g1"), [Discount(kind="percent_off", raw_text="40% off"),
                                     Discount(kind="nonsense", raw_text="?")])
    assert repo.totals().emails == 0


def test_a_failed_batch_keeps_the_batches_before_it(private_url):
    repo = PostgresEmailRepository(private_url, batch_size=1)
    ids = [repo.save(make_email(f"g{i}"), []) for i in range(2)]
    updates = [EmailUpdate(ids[0], [Discount(kind="bogo", raw_text="BOGO")]),
               EmailUpdate(ids[1], [Discount(kind="nonsense", raw_text="?")])]
    with pytest.raises(psycopg.errors.CheckViolation):
        list(repo.apply_updates(updates))
    assert repo.kind_counts() == {"bogo": 1}
    repo.close()


def test_holds_no_transaction_open_between_calls(repo):
    # A backfill can wait a minute for Gmail between saves.
    repo.save(make_email("g1"), [Discount(kind="bogo", raw_text="BOGO", categories=[CategoryTag("home", "phrase")])])
    repo.newest_received_at()
    list(repo.emails_with_discounts())
    assert repo._conn.info.transaction_status == psycopg.pq.TransactionStatus.IDLE
    # Nor after a reader that stopped halfway.
    stream = repo.emails_with_discounts()
    next(stream)
    stream.close()
    assert repo._conn.info.transaction_status == psycopg.pq.TransactionStatus.IDLE


def test_read_only_reads_but_refuses_a_write(repo, private_url):
    repo.save(make_email("g1"), [Discount(kind="bogo", raw_text="BOGO")])
    reader = PostgresEmailRepository(private_url, read_only=True)
    assert len(reader.all_emails()) == len(list(reader.emails_with_discounts())) == 1
    with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        reader.save(make_email("g2"), [])
    with pytest.raises(psycopg.errors.ReadOnlySqlTransaction):
        reader.delete([1])
    reader.close()


def test_says_to_migrate_an_empty_database(empty_url):
    with pytest.raises(DatabaseError, match="tracker migrate"):
        PostgresEmailRepository(empty_url)


def test_an_unreachable_database_is_explained_without_the_password():
    with pytest.raises(DatabaseError) as error:
        PostgresEmailRepository("postgresql://tracker:s3cret@127.0.0.1:1/discounts_private")
    assert "discounts_private" in str(error.value)
    assert "s3cret" not in str(error.value)
