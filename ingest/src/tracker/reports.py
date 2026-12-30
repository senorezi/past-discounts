"""Console output for the CLI commands."""

import random
from datetime import datetime

from tracker.application.backfill import BackfillResult
from tracker.application.forget import ForgetResult
from tracker.application.ingest import IngestResult
from tracker.application.publish import PublishResult
from tracker.application.reclassify import ReclassifyReport

SAMPLES = 30
TIME = "%b %d %I:%M %p"


def print_ingest(result: IngestResult, database: str) -> None:
    window = f"{result.window_start.astimezone().strftime(TIME)} to {result.window_end.astimezone().strftime(TIME)}"
    if result.skipped:
        print(f"Skipped {result.skipped} emails from senders on the ignore list.")
    if not result.saved:
        print(f"No new discount emails from {window}.")
        return

    print(f"New discount emails from {window} ({len(result.saved)} saved to {database})\n")
    for s in result.saved:
        print(f"[{s.email.received_at.astimezone().strftime(TIME)}] {s.email.sender_name}")
        print(f"  {s.email.subject or '(no subject)'}")
        if s.discounts:
            print(f"  -> {', '.join(d.raw_text for d in s.discounts[:6])}")
        print()


def print_backfill(result: BackfillResult) -> None:
    t = result.totals
    print(f"\nBackfill done: {result.added} emails added, {result.with_discounts} with deals.")
    if result.skipped:
        print(f"Skipped {result.skipped} emails from senders on the ignore list.")
    print(f"Database now holds {t.emails} emails, {t.emails_with_discounts} with deals, {t.discounts} discounts.")


def print_forget(result: ForgetResult, database: str) -> None:
    if not result.ignore:
        print("publish.toml lists no senders under ignore: nothing to delete.")
        return
    found = sum(result.emails.values())
    verb = "Deleted" if result.written else "Report only (nothing changed). Would delete"
    print(f"{verb} {found:,} emails from {database}, from {len(result.emails)} of the "
          f"{len(result.ignore)} ignored senders:")
    for company, n in result.emails.most_common():
        print(f"  {company:30} {n:>6,}")
    missing = sorted(result.ignore - set(result.emails))
    if missing:
        print(f"Nothing stored from: {', '.join(missing)}")
    b, a = result.before, result.after
    print(f"Database held {b.emails:,} emails, {b.emails_with_discounts:,} with deals, {b.discounts:,} discounts.")
    if a:
        print(f"It now holds {a.emails:,} emails, {a.emails_with_discounts:,} with deals, {a.discounts:,} discounts. "
              "Run tracker publish to update the website.")


def print_migrate(applied: dict[str, list[str]]) -> None:
    for database, files in applied.items():
        print(f"{database}: " + (f"applied {', '.join(files)}" if files else "already up to date"))


def run_header() -> str:
    return f"===== Run at {datetime.now().strftime('%Y-%m-%d %I:%M %p')} ====="


def print_publish(result: PublishResult, database: str, detailed: bool) -> None:
    snap, redactor = result.snapshot, result.redactor
    deals = sum(len(e.deals) for e in snap.emails)
    print(f"Published {len(snap.emails):,} emails, {deals:,} deals and {len(snap.companies):,} companies "
          f"to {database} (weeks in {snap.timezone}).")
    print("Left out: " + ("; ".join(f"{n:,} emails {reason}" for reason, n in snap.excluded_emails.most_common())
                         or "nothing"))
    removed = [f"{n:,} × {rule}" for rule, n in redactor.counts.most_common() if n]
    if snap.personal_excerpts:
        removed.append(f"{len(snap.personal_excerpts):,} excerpts that read like a form or receipt")
    print("Removed: " + (", ".join(removed) or "nothing"))
    if not redactor.terms:
        print("WARNING: publish.toml lists no names to redact.")
    if result.leaks:
        print(f"CHECK: {len(result.leaks):,} possible personal details remain in public text "
              "(run tracker publish --report to see them).")
    if not detailed:
        return

    rng = random.Random(1)
    print(f"\nLeak check (independent of the redaction; brand names and product codes can show up too): "
          f"{len(result.leaks):,}")
    for leak, text in result.leaks[:40]:
        print(f"  {leak!r} in: {text[:140]!r}")

    print(f"\nExcerpts left out because they read like a form or receipt ({len(snap.personal_excerpts):,}), "
          "15 examples:")
    for text in rng.sample(snap.personal_excerpts, min(15, len(snap.personal_excerpts))):
        print(f"  - {text[:160]!r}")

    print(f"\nRedacted text ({len(redactor.examples):,} pieces), 40 random examples:")
    for before, after in rng.sample(redactor.examples, min(40, len(redactor.examples))):
        print(f"  - {before[:140]!r}\n    {after[:140]!r}")

    print("\nLeft out, by company (most emails first):")
    for reason, companies in snap.excluded_companies.items():
        top = ", ".join(f"{c} ({n})" for c, n in companies.most_common(25))
        more = f", and {len(companies) - 25} more" if len(companies) > 25 else ""
        print(f"  {reason}: {top}{more}")

    print(f"\nEvery public company ({len(snap.companies)}): name [domain] emails")
    for c in snap.companies:
        print(f"  {c.name} [{c.id}] {c.emails}")

    print("\n50 random public emails (subject, then the excerpt of the first deal):")
    for e in rng.sample(snap.emails, min(50, len(snap.emails))):
        print(f"- {e.local_date} {e.company_id}: {e.subject[:110]!r}")
        ctx = e.deals[0].context
        if ctx:
            print(f"    {ctx.before[-90:]}[{ctx.match}]{ctx.after[:90]}")


def _pct(part: int, whole: int) -> str:
    return f"{part:,} ({part / whole:.0%})" if whole else "0"


def print_reclassify(r: ReclassifyReport) -> None:
    print(f"\n{'Updated' if r.written else 'Report only (nothing changed)'}: {r.total:,} emails")
    print(f"Emails whose stored text needed cleaning: {r.stats['cleaned']:,}")

    print("\nDiscounts by kind (stored before -> detected now):")
    for kind in sorted(set(r.before) | set(r.after)):
        print(f"  {kind:14} {r.before.get(kind, 0):>7,} -> {r.after.get(kind, 0):>7,}")

    n = r.stats["pct_emails"]
    print(f"\nEmails with a percent-off discount: {n:,}. Of those, at least one percent-off discount has:")
    print(f"  an offer phrase (items)   {_pct(r.stats['pct_items'], n)}")
    print(f"  a scope                   {_pct(r.stats['pct_scope'], n)}")
    print(f"  a category from its words {_pct(r.stats['pct_phrase_cat'], n)}")
    print(f"  a category, incl. sender  {_pct(r.stats['pct_any_cat'], n)}")
    print(f"  a scope or a category     {_pct(r.stats['pct_scope_or_cat'], n)}")

    print("\nPercent and dollar discounts by scope:")
    for scope, count in r.scopes.most_common():
        print(f"  {str(scope):10} {count:>7,}")
    print("\n...by where they were found:")
    for source, count in r.sources.most_common():
        print(f"  {source:10} {count:>7,}")
    print("\n...by condition:")
    for condition, count in r.conditions.most_common():
        print(f"  {condition:12} {count:>7,}")
    print("\n...by category (from words / from sender):")
    cats = r.categories
    for category in sorted({c for c, _ in cats}, key=lambda c: -(cats[(c, 'phrase')] + cats[(c, 'sender')])):
        print(f"  {category:14} {cats[(category, 'phrase')]:>6,} / {cats[(category, 'sender')]:>6,}")

    print(f"\n{SAMPLES} random emails with a percent-off discount:")
    rng = random.Random(1)  # the same sample every run, so runs can be compared
    for subject, found in rng.sample(r.samples, min(SAMPLES, len(r.samples))):
        print(f"- {(subject or '')[:80]}")
        for d in found[:3]:
            names = ", ".join(t.category if t.method == "phrase" else f"{t.category} (sender)"
                              for t in d.categories)
            print(f"    {d.raw_text!r} [{d.source}] scope={d.scope} items={d.items!r} categories=[{names}]")
