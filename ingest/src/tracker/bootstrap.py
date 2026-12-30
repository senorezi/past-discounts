"""Composition root: the one place that knows which adapter implements which port.

Use cases receive their dependencies through their constructors. Tests build
them with fakes instead (see tests/application/fakes.py).
"""

from functools import cached_property
from zoneinfo import ZoneInfo

from tracker.application.backfill import Backfill
from tracker.application.forget import ForgetSenders
from tracker.application.ingest import IngestNewEmails
from tracker.application.ports import EmailRepository
from tracker.application.promotions import SyncPromotions
from tracker.application.publish import PublishReadModel
from tracker.application.reclassify import Reclassify
from tracker.domain.redaction import Redactor
from tracker.infrastructure import gmail_auth, migrate, postgres
from tracker.infrastructure.clock import SystemClock
from tracker.infrastructure.config import Settings
from tracker.infrastructure.gmail_source import GmailMailSource, build_service
from tracker.infrastructure.postgres_private import PostgresEmailRepository
from tracker.infrastructure.postgres_public import PostgresPublicStore
from tracker.infrastructure.publish_config import load_ignore, load_publish_config


class Container:
    def __init__(self, settings: Settings, interactive: bool = False):
        """interactive: allow opening a browser to sign in to Gmail if the login has expired."""
        self.settings = settings
        self._interactive = interactive
        self.clock = SystemClock()

    @cached_property
    def repository(self) -> EmailRepository:
        return self._open_private()

    def _open_private(self, read_only: bool = False) -> EmailRepository:
        return PostgresEmailRepository(self.settings.private, read_only)

    def migrate(self) -> dict[str, list[str]]:
        """Brings both databases' tables up to date. Returns the files applied, by database."""
        applied = {}
        for database, folder in ((self.settings.private, migrate.PRIVATE), (self.settings.public, migrate.PUBLIC)):
            with postgres.connect(database) as conn:
                applied[postgres.database_name(database)] = migrate.migrate(conn, folder)
        return applied

    @cached_property
    def mail_source(self) -> GmailMailSource:
        creds = gmail_auth.load_credentials(
            self.settings.credentials_file, self.settings.token_file, self._interactive
        )
        return GmailMailSource(build_service(creds))

    def sign_in(self, open_browser: bool, port: int) -> None:
        gmail_auth.sign_in(self.settings.credentials_file, self.settings.token_file, open_browser, port)

    def ingest(self) -> IngestNewEmails:
        return IngestNewEmails(self.mail_source, self.repository, self.clock,
                               ignore=load_ignore(self.settings.publish_config))

    def backfill(self) -> Backfill:
        return Backfill(self.mail_source, self.repository, self.clock,
                        ignore=load_ignore(self.settings.publish_config))

    def forget(self, write: bool) -> ForgetSenders:
        # Needs publish.toml: deleting with no ignore list would be a mistake, not a no-op.
        ignore = load_publish_config(self.settings.publish_config).rules.ignore
        repo = self.repository if write else self._open_private(read_only=True)
        return ForgetSenders(repo, ignore)

    def sync_promotions(self) -> SyncPromotions:
        return SyncPromotions(self.mail_source, self.repository)

    def publish(self) -> PublishReadModel:
        config = load_publish_config(self.settings.publish_config)
        return PublishReadModel(
            repo=self.repository,
            store=PostgresPublicStore(self.settings.public),
            rules=config.rules,
            redactor=Redactor(config.redact, config.keep),
            tz=ZoneInfo(self.settings.site_timezone),
            tz_name=self.settings.site_timezone,
            clock=self.clock,
        )

    def reclassify(self, write: bool) -> Reclassify:
        repo = self.repository if write else self._open_private(read_only=True)
        return Reclassify(repo)
