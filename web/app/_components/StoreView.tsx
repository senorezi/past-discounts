"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Company, StoreEmail, StoreProfile } from "@/core/domain/types";
import { monthOf, weekStartInMonth } from "@/core/domain/weeks";
import { formatDayIn, formatDollars, plural, storeHref } from "@/lib/format";
import { parseHistoryView, withHistoryView } from "@/lib/historyView";
import { SERIES_COLORS, useColorScheme } from "@/lib/palette";
import { STORES } from "@/lib/routes";
import { bestFigure, ladderRows, storeLine, weeksNote } from "@/lib/storeText";
import CompanyPicker from "./CompanyPicker";
import DiscountHistory from "./DiscountHistory";
import { getJson } from "./fetchJson";
import styles from "./page.module.css";
import StoreLogo from "./StoreLogo";
import { Email } from "./WeekOffers";

/** The store's own bars use the first series color, as it would on the Discounts tab. */
const SLOT = 0;

/** "85%" or "up to 85%", with "up to" quieter than the number. */
function Value({ value, upTo, unit = "percent" }: { value: number; upTo: boolean; unit?: "percent" | "dollar" }) {
  return (
    <>
      {upTo && <span className={styles.valueUpTo}>up to </span>}
      {unit === "dollar" ? formatDollars(value) : `${value}%`}
    </>
  );
}

/** A chevron that turns when its row opens. Drawn, so it matches the line weight of the rest of the page. */
function Chevron() {
  return (
    <svg className={styles.chevron} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4 2.5 7.5 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** One of the best weeks: a one-line row that opens in place to show its email. */
function BestWeek({
  email,
  year,
  color,
  open,
  onToggle,
  onOpenWeek,
}: {
  email: StoreEmail;
  year: string;
  color: string;
  open: boolean;
  onToggle: () => void;
  onOpenWeek: () => void;
}) {
  const panelId = useId();
  const deal = email.deals[0];
  return (
    <li className={styles.bestWeek}>
      <button type="button" className={styles.rowButton} aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className={styles.rowValue}>
          <Value value={deal.value} upTo={deal.upTo} />
        </span>
        <span className={styles.rowTrack} aria-hidden="true">
          <span className={styles.rowBar} style={{ width: `${deal.value}%`, background: color }} />
        </span>
        <span className={styles.rowDate}>Week of {formatDayIn(email.week, year)}</span>
        <span className={styles.rowText}>{email.subject || "(no subject)"}</span>
        <Chevron />
      </button>
      <div id={panelId} className={styles.rowPanel} hidden={!open}>
        <ul className={styles.emails}>
          <Email
            email={email}
            action={
              <button type="button" className={`${styles.textButton} ${styles.inlineLink}`} onClick={onOpenWeek}>
                See this week in the history
              </button>
            }
          />
        </ul>
      </div>
    </li>
  );
}

/** A dollar amount off with only what it needs: the amount, its week, and the sentence it came from. */
function DollarRow({ email, year }: { email: StoreEmail; year: string }) {
  const deal = email.deals[0];
  return (
    <li className={styles.dollarRow}>
      <span className={styles.rowValue}>
        <Value value={deal.value} upTo={deal.upTo} unit="dollar" />
      </span>
      <span className={styles.rowDate}>Week of {formatDayIn(email.week, year)}</span>
      <span className={styles.dollarSentence}>
        {deal.context ? (
          <>
            {deal.context.before}
            <mark>{deal.context.match}</mark>
            {deal.context.after}
          </>
        ) : (
          email.subject
        )}
      </span>
    </li>
  );
}

/** One store's year: three figures, its discount history, how often it reached each level, best weeks, other offers. */
export default function StoreView({ companyId }: { companyId: string }) {
  const router = useRouter();
  const scheme = useColorScheme();
  const color = SERIES_COLORS[scheme][SLOT];
  // The history's year, month and week (DiscountHistory reads and changes them).
  const historyView = parseHistoryView(useSearchParams());
  const historyRef = useRef<HTMLDivElement>(null);

  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [profile, setProfile] = useState<{ key: string; body: StoreProfile } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openWeek, setOpenWeek] = useState<string | null>(null); // the best week whose row is open

  useEffect(() => {
    getJson<Company[]>("/api/companies")
      .then(setCompanies)
      .catch(() => setCompanies([])); // the picker just stays empty
  }, []);

  const query = `company=${encodeURIComponent(companyId)}`;
  useEffect(() => {
    const controller = new AbortController();
    getJson<StoreProfile>(`/api/store?${query}`, controller.signal)
      .then((body) => {
        setProfile({ key: query, body });
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      });
    return () => controller.abort();
  }, [query]);

  const p = profile?.body ?? null;
  const loading = profile?.key !== query && !error;

  /** Opens an email's week in the history above, and moves focus there so keyboard and screen reader users land on it. */
  const showInHistory = (day: string) => {
    const view = { month: monthOf(day), week: weekStartInMonth(day) };
    window.history.pushState(null, "", withHistoryView(storeHref(companyId), view));
    historyRef.current?.scrollIntoView({ block: "start" });
    historyRef.current?.focus({ preventScroll: true });
  };

  const name = companies?.find((c) => c.id === companyId)?.name ?? (p?.id === companyId ? p.name : companyId);
  // This year, for dates: "Week of Dec 29, 2025" gets its year, "Week of Feb 23" doesn't.
  const year = p?.months[0]?.month.slice(0, 4) ?? "";
  const best = p ? bestFigure(p) : null;
  const ladder = p?.enough ? ladderRows(p) : [];

  return (
    <>
      <title>{`${name} discounts · Past Discounts`}</title>

      <div className={styles.filters}>
        <CompanyPicker
          companies={companies ?? []}
          selected={{ id: companyId, name, color }}
          onPick={(c) => {
            // Another store opens on the same year.
            router.push(withHistoryView(storeHref(c.id), { year: historyView.year }));
          }}
          disabled={companies === null}
        />
      </div>

      {error && (
        <section className={styles.card}>
          <p className={styles.error}>
            Couldn&rsquo;t show {name}. {error}{" "}
            <Link href={STORES} className={styles.inlineLink}>
              See every store
            </Link>
            .
          </p>
        </section>
      )}

      {!error && !p && <p className={styles.empty}>Loading…</p>}

      {!error && p && best && (
        <div className={`${styles.stack} ${loading ? styles.stale : ""}`} aria-busy={loading}>
          <section className={styles.card} aria-labelledby="store-name">
            <h2 id="store-name" className={`${styles.cardTitle} ${styles.withLogo}`}>
              <StoreLogo id={p.id} name={p.name} size={24} />
              {p.name}
            </h2>
            <p className={styles.cardNote}>{storeLine(p)}</p>
            <dl className={`${styles.figures} ${styles.figuresLarge}`}>
              <div>
                <dt>Typical week</dt>
                <dd className={styles.figureValue}>{p.typical !== null ? `${p.typical}%` : "—"}</dd>
                <dd className={styles.figureNote}>{p.enough ? "the median week" : "too few weeks to tell"}</dd>
              </div>
              <div>
                <dt>Best</dt>
                <dd className={styles.figureValue}>{best.value}</dd>
                <dd className={styles.figureNote}>{best.note}</dd>
              </div>
              <div>
                <dt>Weeks with a discount</dt>
                <dd className={styles.figureValue}>
                  {p.weeksWithDeal} of {p.weeksSoFar}
                </dd>
                <dd className={styles.figureNote}>{weeksNote(p)}</dd>
              </div>
            </dl>
          </section>

          <div ref={historyRef} className={styles.anchor} tabIndex={-1}>
            <DiscountHistory stores={[{ id: p.id, name: p.name, color }]} single />
          </div>

          {ladder.length > 0 && (
            <section className={`${styles.card} ${p.topEmails.length > 0 ? styles.half : ""}`} aria-labelledby="store-ladder">
              <h2 id="store-ladder" className={styles.cardTitle}>
                How often {p.name} reached each level
              </h2>
              <p className={styles.cardNote}>Weeks whose best offer reached it, of {p.weeksSoFar}.</p>
              <ul className={styles.ladder}>
                {ladder.map((r) => (
                  <li key={r.atLeast} className={styles.ladderRow}>
                    <span className={styles.ladderLabel}>{r.atLeast}% or more</span>
                    <span className={styles.ladderTrack} aria-hidden="true">
                      <span
                        className={styles.ladderBar}
                        style={{ width: `${(r.weeks / p.weeksSoFar) * 100}%`, background: color }}
                      />
                    </span>
                    <span className={styles.ladderCount}>
                      {r.weeks === p.weeksSoFar ? "every week" : r.weeks === 0 ? "never" : `${r.weeks} of ${p.weeksSoFar}`}
                    </span>
                    <span className={styles.ladderTag}>{r.typical && <span className={styles.scope}>typical</span>}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.topEmails.length > 0 && (
            <section className={`${styles.card} ${ladder.length > 0 ? styles.half : ""}`} aria-labelledby="store-best">
              <h2 id="store-best" className={styles.cardTitle}>
                Best weeks
              </h2>
              <p className={styles.cardNote}>Open one to see its email.</p>
              <ul className={styles.rows}>
                {p.topEmails.map((email) => (
                  <BestWeek
                    key={email.id}
                    email={email}
                    year={year}
                    color={color}
                    open={openWeek === email.week}
                    onToggle={() => setOpenWeek((w) => (w === email.week ? null : email.week))}
                    onOpenWeek={() => showInHistory(email.day)}
                  />
                ))}
              </ul>
            </section>
          )}

          <section className={styles.card} aria-labelledby="store-other">
            <h2 id="store-other" className={styles.cardTitle}>
              Other offers
            </h2>
            <dl className={styles.figures}>
              <div>
                <dt>Dollar amount off</dt>
                <dd className={styles.figureValue}>{plural(p.dollarOff.emails, "email")}</dd>
                <dd className={styles.figureNote}>
                  {p.dollarOff.typical !== null ? `typically ${formatDollars(p.dollarOff.typical)}` : " "}
                </dd>
              </div>
              <div>
                <dt>Free shipping</dt>
                <dd className={styles.figureValue}>{plural(p.freeShippingEmails, "email")}</dd>
              </div>
              <div>
                <dt>Buy one, get one</dt>
                <dd className={styles.figureValue}>{plural(p.bogoEmails, "email")}</dd>
              </div>
            </dl>
            {p.dollarOff.top.length > 0 && (
              <>
                <h3 className={styles.subheading}>Biggest dollar amounts off</h3>
                <p className={styles.cardNote}>Often needs a minimum order.</p>
                <ul className={styles.rows}>
                  {p.dollarOff.top.map((email) => (
                    <DollarRow key={email.id} email={email} year={year} />
                  ))}
                </ul>
              </>
            )}
          </section>

          <details className={styles.method}>
            <summary>How these are counted</summary>
            <ul>
              <li>
                A week&rsquo;s figure is the best percentage discount in any of {p.name}&rsquo;s emails that week. Weeks
                start on Monday, Eastern time. A week without an email has no figure, even if the store had a sale.
              </li>
              <li>
                In the discount history, a week that crosses into another month is split between the two. &ldquo;No
                offers on record&rdquo; means we have no email with an offer from then, not that there was no sale.
              </li>
              <li>
                &ldquo;Up to&rdquo; offers (&ldquo;up to 70% off&rdquo;) advertise the best case; exact discounts apply as
                stated. Both count everywhere on this page. Best names the highest exact one, and the highest &ldquo;up
                to&rdquo; when that&rsquo;s more.
              </li>
              <li>
                The typical week is the median of the weeks with a discount. With fewer than 5 such weeks, there&rsquo;s
                too little to say what&rsquo;s typical.
              </li>
              <li>Best weeks are the 5 weeks with the highest discount, one email each; on a tie, the most recent week.</li>
              <li>
                Dollar amounts often need a minimum order or apply to one product, so each is shown with the sentence it
                came from.
              </li>
              <li>
                One year of emails shows this year&rsquo;s pattern, not a reliable season. What an offer applies to
                (Sitewide, Women&rsquo;s shoes) is a guess from the email&rsquo;s wording; &ldquo;probably&rdquo; marks what the store
                usually sells.
              </li>
            </ul>
          </details>
        </div>
      )}
    </>
  );
}
