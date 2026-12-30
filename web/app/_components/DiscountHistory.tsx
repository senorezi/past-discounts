"use client";

import { useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import type { DetailsResult, HistoryResult } from "@/core/application/useCases";
import { weekOf } from "@/core/domain/weeks";
import { formatMonth, plural } from "@/lib/format";
import {
  bestOf,
  cellState,
  hasDiscount,
  headline,
  monthColumns,
  weekColumns,
  weeksHint,
  type Column,
} from "@/lib/history";
import {
  openingMonth,
  openingWeek,
  parseHistoryView,
  shortView,
  shownMonth,
  withHistoryView,
  type AutoOpen,
  type HistoryView,
} from "@/lib/historyView";
import { getJson } from "./fetchJson";
import styles from "./history.module.css";
import HistoryChart from "./HistoryChart";
import HistoryTable from "./HistoryTable";
import page from "./page.module.css";
import WeekOffers from "./WeekOffers";

/** href: the store's page, when its name should lead there. */
export type HistoryStore = { id: string; name: string; color: string; href?: string };

type Props = {
  stores: HistoryStore[];
  /** One store, already named on the page: the heading gives its answer and the bars are taller. */
  single?: boolean;
  /** The offer the store was picked by: the week with its day opens. A new object is a new pick. */
  offer?: { day: string };
};

/** Loads a URL's JSON, keeping the last result while the next one loads. Nothing is loaded without a URL. */
function useJson<T>(url: string | null) {
  const [loaded, setLoaded] = useState<{ url: string; body: T } | null>(null);
  const [failed, setFailed] = useState<{ url: string; message: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    getJson<T>(url, controller.signal)
      .then((body) => {
        setLoaded({ url, body });
        setFailed(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setFailed({ url, message: err.message });
      });
    return () => controller.abort();
  }, [url]);
  const error = failed && failed.url === url ? failed.message : null;
  return { data: loaded?.body ?? null, error, loading: url !== null && !error && loaded?.url !== url };
}

function Arrow({ back = false }: { back?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d={back ? "M10 3.5 5.5 8l4.5 4.5" : "M6 3.5 10.5 8 6 12.5"} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** ‹ 2026 ›, or ‹ › beside a heading that names the month. The arrows stay focusable at the ends, so stepping never loses the keyboard's place. */
function Stepper({ label, unit, previous, next }: { label?: string; unit: string; previous?: () => void; next?: () => void }) {
  return (
    <div className={styles.stepper} role="group" aria-label={`Choose a ${unit}`}>
      <button type="button" aria-label={`Previous ${unit}`} aria-disabled={!previous} onClick={previous}>
        <Arrow back />
      </button>
      {label && <span aria-live="polite">{label}</span>}
      <button type="button" aria-label={`Next ${unit}`} aria-disabled={!next} onClick={next}>
        <Arrow />
      </button>
    </div>
  );
}

/**
 * When a store discounts most: a year by month, the chosen month by week under it, and a chosen
 * week's emails under that. What's chosen lives in the address (lib/historyView.ts).
 */
export default function DiscountHistory({ stores, single = false, offer }: Props) {
  const view = parseHistoryView(useSearchParams());
  // A week's emails open by themselves when a store is picked or a month is chosen, until the visitor
  // closes them. It isn't in the address: only a week someone chose is.
  const [autoOpen, setAutoOpen] = useState<AutoOpen>("offer");
  const ids = stores.map((s) => s.id);
  const [knownIds, setKnownIds] = useState(ids);
  if (ids.join() !== knownIds.join()) {
    setKnownIds(ids);
    if (ids.some((id) => !knownIds.includes(id))) setAutoOpen("offer");
  }
  // Clicking the offer of the store already shown opens its emails again.
  const [knownOffer, setKnownOffer] = useState(offer);
  if (offer && offer !== knownOffer) {
    setKnownOffer(offer);
    setAutoOpen("offer");
  }
  const [asTable, setAsTable] = useState(false);
  const weeksRef = useRef<HTMLDivElement>(null);
  const weekRef = useRef<HTMLHeadingElement>(null);
  // What to bring into view once it's drawn: with several stores, it changes below the screen.
  const revealNext = useRef<"weeks" | "emails" | null>(null);

  const companies = `companies=${encodeURIComponent(stores.map((s) => s.id).join(","))}`;
  const history = useJson<HistoryResult>(`/api/history?${companies}${view.year ? `&year=${view.year}` : ""}`);
  const data = history.data;

  const opening = data ? openingMonth(data.stores, data.year, data.today, offer?.day) : "";
  const month = data ? shownMonth(view, data.year, data.today, opening) : undefined;
  // A week from the address counts only if it's in the month shown and has started.
  const chosen = data && month === view.month && view.week && view.week <= data.today ? view.week : undefined;
  const week = chosen ?? (data && month ? openingWeek(data.stores, month, autoOpen, offer?.day) : undefined);
  const details = useJson<DetailsResult>(week ? `/api/details?${companies}&week=${weekOf(week)}&month=${month}` : null);

  useEffect(() => {
    const target = revealNext.current === "weeks" ? weeksRef.current : revealNext.current === "emails" ? weekRef.current : null;
    revealNext.current = null;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "nearest" });
  }, [month, week]);

  if (!data || !month) {
    return (
      <section className={`${page.card} ${styles.history}`} aria-label="Discount history">
        {history.error ? (
          <p className={page.error}>Couldn&rsquo;t load the discount history. {history.error}</p>
        ) : (
          <p className={`${page.empty} ${styles.loading}`}>Loading…</p>
        )}
      </section>
    );
  }

  const newestYear = data.years[data.years.length - 1];
  const go = (next: HistoryView, open: AutoOpen = "newest") => {
    // Next.js updates the address in a transition: this goes with it, so the old month's emails don't flash.
    startTransition(() => setAutoOpen(open));
    const address = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, "", withHistoryView(address, shortView(next, newestYear, opening)));
  };
  const step = <T,>(list: T[], at: number, show: (item: T) => void) => ({
    previous: at > 0 ? () => show(list[at - 1]) : undefined,
    next: at >= 0 && at < list.length - 1 ? () => show(list[at + 1]) : undefined,
  });

  const months = monthColumns(data.year, data.today);
  const weeks = weekColumns(month, data.today);
  const monthName = `${formatMonth(month, true)} ${data.year}`;
  const byId = new Map(data.stores.map((s) => [s.id, s]));
  // A store just added has no history until the next result arrives.
  const shown = stores.flatMap((s) => {
    const own = byId.get(s.id);
    return own ? [{ ...s, href: s.href && withHistoryView(s.href, view), months: own.months, weeks: own.weeks }] : [];
  });
  const byMonth = shown.map((s) => ({ ...s, points: s.months }));
  const byWeek = shown.map((s) => ({ ...s, points: s.weeks }));
  // One key for both charts, with only what's in them
  const cells = [
    ...byMonth.flatMap((s) => months.map((c): [Column, typeof s.points] => [c, s.points])),
    ...byWeek.flatMap((s) => weeks.map((c): [Column, typeof s.points] => [c, s.points])),
  ];
  const states = new Set(cells.map(([column, points]) => cellState(column, points)));
  const anyUpTo = cells.some(([column, points]) => points[column.key]?.upTo);

  // Moving to another year or month opens its newest emails.
  const selectMonth = (key: string) => {
    revealNext.current = "weeks";
    go({ month: key });
  };
  const selectWeek = (key: string) => {
    if (key === week) return go({ month }, "closed");
    revealNext.current = "emails";
    go({ month, week: key });
  };
  const started = months.filter((c) => !c.future).map((c) => c.key);
  const selectedWeek = weeks.find((c) => c.key === week);
  const hint = weeksHint(hasDiscount(weeks, byWeek.map((s) => s.points)), monthName);
  const View = asTable ? HistoryTable : HistoryChart;

  return (
    <section className={`${page.card} ${styles.history}`} aria-label="Discount history" aria-busy={history.loading}>
      <div className={styles.charts}>
        <div className={styles.head} data-long>
          <h2 className={styles.title}>
            {single && byMonth[0] ? headline(bestOf(months, byMonth[0].points), data.year) : "Highest discount % per month"}
          </h2>
          <p className={styles.hint}>Select a month to see its weeks</p>
          <Stepper label={data.year} unit="year" {...step(data.years, data.years.indexOf(data.year), (year) => go({ year }))} />
        </div>

        {history.error && <p className={styles.inlineError}>Couldn&rsquo;t update the history. {history.error}</p>}

        <div className={history.loading ? page.stale : undefined}>
          {shown.length > 0 && (
            <>
              <View columns={months} stores={byMonth} unit="month" place={data.year} single={single} selected={month} onSelect={selectMonth} />
              <div ref={weeksRef} className={styles.weeks}>
                <div className={styles.head}>
                  <h3 className={styles.title} aria-live="polite">
                    {monthName}
                  </h3>
                  <p className={styles.hint} role="status">
                    {hint}
                  </p>
                  <Stepper unit="month" {...step(started, started.indexOf(month), (key) => go({ month: key }))} />
                </div>
                <View columns={weeks} stores={byWeek} unit="week" place={monthName} single={single} selected={week} onSelect={selectWeek} />
              </div>
            </>
          )}
          <div className={styles.foot}>
            {!asTable && anyUpTo && (
              <>
                <span className={styles.key}>
                  <i className={styles.keyBar} /> Exact
                </span>
                <span className={styles.key}>
                  <i className={styles.keyBar} data-upto /> Up to
                </span>
              </>
            )}
            {!asTable && states.has("no-percentage") && (
              <span className={styles.key}>
                <i className={styles.none} /> No % off
              </span>
            )}
            {!asTable && states.has("no-record") && (
              <span className={styles.key}>
                <i className={styles.keyRecord} /> No offers on record
              </span>
            )}
            <button type="button" className={styles.textButton} onClick={() => setAsTable(!asTable)}>
              Show as {asTable ? "chart" : "table"}
            </button>
          </div>
        </div>
      </div>

      {selectedWeek ? (
        <div className={styles.week} aria-busy={details.loading}>
          <div className={styles.weekHead}>
            <h3 ref={weekRef} className={styles.weekTitle}>
              {selectedWeek.name}
            </h3>
            <span className={styles.note} role="status">
              {details.data &&
                !details.loading &&
                plural(details.data.companies.reduce((n, c) => n + c.emails.length, 0), "email")}
            </span>
          </div>
          {details.error ? (
            <p className={styles.inlineError}>Couldn&rsquo;t load these emails. {details.error}</p>
          ) : details.data ? (
            <div className={details.loading ? page.stale : undefined}>
              <WeekOffers
                week={week!}
                single={single}
                companies={shown.flatMap((s) => {
                  const own = details.data!.companies.find((c) => c.id === s.id);
                  return own ? [{ ...own, href: s.href }] : [];
                })}
              />
            </div>
          ) : (
            <p className={styles.noEmails}>Loading…</p>
          )}
        </div>
      ) : (
        // Only where the emails sit beside the charts: elsewhere there's no empty half to explain.
        <p className={styles.noWeek}>{hint}</p>
      )}
    </section>
  );
}
