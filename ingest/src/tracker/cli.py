"""Command line for the tracker.

    tracker auth [--no-browser] [--port 8765]   sign in to Gmail
    tracker ingest [--log FILE]                 fetch new emails
    tracker backfill --since 2026-01-01         fetch every email since a date (resumable)
    tracker reclassify [--report] [--db URL]    re-run detection on stored emails
    tracker forget [--report] [--db URL]        delete stored emails from senders on the ignore list
    tracker promotions                          record which stored emails are in Promotions
    tracker publish [--report]                  rebuild the public database the website reads
    tracker daily [--log FILE]                  ingest, then publish (the scheduled run)
    tracker migrate                             create or update the Postgres tables

Paths and database addresses come from environment variables; see tracker.infrastructure.config.
"""

import argparse
import logging
import sys
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfoNotFoundError

from tracker import reports
from tracker.bootstrap import Container
from tracker.infrastructure.config import Settings, SettingsError
from tracker.infrastructure.gmail_auth import SignInError
from tracker.infrastructure.migrate import MigrationError
from tracker.infrastructure.postgres import DatabaseError
from tracker.infrastructure.publish_config import PublishConfigError


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="tracker", description="Find discounts in promotional emails.")
    commands = parser.add_subparsers(dest="command", required=True)

    def gmail_command(name: str, help: str) -> argparse.ArgumentParser:
        cmd = commands.add_parser(name, help=help)
        cmd.add_argument("--log", type=Path, help="append output to this file (for scheduled runs)")
        cmd.add_argument("--sign-in", action="store_true",
                         help="open a browser to sign in if the Gmail login has expired")
        return cmd

    auth = commands.add_parser("auth", help="sign in to Gmail and save the login")
    auth.add_argument("--no-browser", action="store_true",
                      help="print the sign-in URL instead of opening a browser (on a server)")
    auth.add_argument("--port", type=int, default=0,
                      help="local port Google redirects to; tunnel it over SSH when on a server")

    gmail_command("ingest", "fetch emails received since the last run")
    backfill = gmail_command("backfill", "fetch every matching email since a date (resumable)")
    backfill.add_argument("--since", type=date.fromisoformat, metavar="YYYY-MM-DD", required=True)
    gmail_command("promotions", "record which stored emails are in Gmail's Promotions tab")
    gmail_command("daily", "fetch new emails, then rebuild the public database")

    publish = commands.add_parser("publish", help="rebuild the public database the website reads (no Gmail)")
    publish.add_argument("--report", action="store_true",
                         help="also list every public company and samples of redacted text, for review")

    reclassify = commands.add_parser("reclassify", help="re-run detection on every stored email (no Gmail)")
    reclassify.add_argument("--report", action="store_true", help="print the report without changing anything")
    reclassify.add_argument("--db", metavar="URL", help="Postgres address of a database to use instead of the configured one")

    forget = commands.add_parser("forget", help="delete stored emails from senders on the ignore list (no Gmail)")
    forget.add_argument("--report", action="store_true", help="show what would be deleted without changing anything")
    forget.add_argument("--db", metavar="URL", help="Postgres address of a database to use instead of the configured one")

    commands.add_parser("migrate", help="create or update the tables of both databases")
    return parser


def _setup_output(log_file: Path | None) -> None:
    if log_file:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        sys.stdout = sys.stderr = open(log_file, "a", encoding="utf-8")
        print(reports.run_header())
    else:
        sys.stdout.reconfigure(errors="replace")  # emoji in subjects on Windows consoles
    # Progress from the use cases; Google's libraries only for warnings.
    logging.basicConfig(level=logging.WARNING, format="%(message)s", stream=sys.stdout, force=True)
    logging.getLogger("tracker").setLevel(logging.INFO)


def run(args: argparse.Namespace, settings: Settings) -> None:
    if args.command in ("reclassify", "forget") and args.db:
        settings = settings.with_private(args.db)
    container = Container(settings, interactive=getattr(args, "sign_in", False))

    if args.command == "auth":
        container.sign_in(open_browser=not args.no_browser, port=args.port)
        print(f"Signed in. Login saved to {settings.token_file}.")
    elif args.command == "ingest":
        reports.print_ingest(container.ingest().run(), settings.private_name)
    elif args.command == "backfill":
        since = datetime.combine(args.since, datetime.min.time()).astimezone()  # local midnight
        reports.print_backfill(container.backfill().run(since))
    elif args.command == "promotions":
        result = container.sync_promotions().run()
        print(f"{result.promotion_ids:,} emails in Promotions; {result.updated:,} stored emails updated.")
    elif args.command == "publish":
        reports.print_publish(container.publish().run(), settings.public_name, detailed=args.report)
    elif args.command == "daily":
        reports.print_ingest(container.ingest().run(), settings.private_name)
        reports.print_publish(container.publish().run(), settings.public_name, detailed=False)
    elif args.command == "reclassify":
        write = not args.report
        reports.print_reclassify(container.reclassify(write).run(write))
    elif args.command == "forget":
        write = not args.report
        reports.print_forget(container.forget(write).run(write), settings.private_name)
    elif args.command == "migrate":
        reports.print_migrate(container.migrate())


def main(argv: list[str] | None = None) -> None:
    args = _parser().parse_args(argv)
    _setup_output(getattr(args, "log", None))
    try:
        run(args, Settings.from_env())
    except (SignInError, PublishConfigError, SettingsError, DatabaseError, MigrationError) as err:
        print(err)
        raise SystemExit(1)
    except ZoneInfoNotFoundError as err:
        print(f"SITE_TIMEZONE isn't a known time zone: {err}. Use a name like America/New_York.")
        raise SystemExit(1)
    finally:
        sys.stdout.flush()
