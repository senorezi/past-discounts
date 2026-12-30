"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import type { StandoutsResult } from "@/core/application/useCases";
import type { Standout } from "@/core/domain/types";
import { formatWeek, storeHref } from "@/lib/format";
import { STORES } from "@/lib/routes";
import { getJson } from "./fetchJson";
import styles from "./page.module.css";
import StoreLogo from "./StoreLogo";

/** The week's biggest offers. */
export function useStandouts() {
  const [body, setBody] = useState<StandoutsResult | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    getJson<StandoutsResult>("/api/standouts", controller.signal)
      .then(setBody)
      .catch((err: Error) => {
        if (err.name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, []);
  return { body, failed };
}

type Props = {
  standouts: ReturnType<typeof useStandouts>;
  /** The store shown below, and the color of its bars. */
  selected?: { id: string; color: string };
  /** Shows the store, with the week of this offer open. */
  onPick: (offer: Standout) => void;
};

/** "Nov 28 – Dec 4", or one day when the window is a single day. */
function formatRange(from: string, to: string): string {
  return from === to ? formatWeek(to) : `${formatWeek(from)} – ${formatWeek(to)}`;
}

function Tile({
  offer,
  place,
  color,
  onPick,
}: {
  offer: Standout;
  /** 0 for the biggest offer: the tiles fade in in this order. */
  place: number;
  /** Set when this store is the one shown. */
  color: string | undefined;
  onPick: () => void;
}) {
  return (
    <li className={styles.standout} style={{ "--place": place } as CSSProperties}>
      <Link href={storeHref(offer.id)} className={`${styles.storeLink} ${styles.standoutStore}`}>
        {color && (
          <svg width="16" height="2" aria-hidden="true">
            <rect width="16" height="2" rx="1" fill={color} />
          </svg>
        )}
        <StoreLogo id={offer.id} name={offer.name} />
        {offer.name}
      </Link>
      {/* The offer shows its store below. Only the name above opens the store's page. */}
      <button
        type="button"
        className={styles.standoutToggle}
        aria-label={`Show ${offer.name}, ${offer.upTo ? "up to " : ""}${offer.value}% off`}
        aria-pressed={color !== undefined}
        onClick={onPick}
      >
        <span className={styles.standoutValue}>
          {offer.upTo && <span className={styles.valueUpTo}>up to </span>}
          {offer.value}%
        </span>
        {/* The offer on 0–100%. The number above carries the same value. */}
        <span className={styles.standoutTrack} aria-hidden="true">
          <span className={styles.standoutBar} style={{ width: `${offer.value}%` }} />
        </span>
      </button>
    </li>
  );
}

/** The biggest percentage discounts of the last 7 days, one per store. */
export default function Standouts({ standouts: { body, failed }, selected, onPick }: Props) {
  // The page works without the strip; if it can't load, leave it out.
  if (failed) return null;

  return (
    <section className={styles.standouts} aria-labelledby="standouts-title" aria-busy={!body}>
      <div className={styles.standoutsHead}>
        <h2 id="standouts-title" className={styles.cardTitle}>
          Biggest offers this week
        </h2>
        {body && <p className={styles.cardNote}>{formatRange(body.from, body.to)}</p>}
      </div>
      {body && body.offers.length === 0 ? (
        <p className={styles.cardNote}>
          No offers to show for the last 7 days yet. <Link href={STORES} className={styles.inlineLink}>
            See every store
          </Link>.
        </p>
      ) : (
        <ul className={styles.standoutList}>
          {(body?.offers ?? []).map((offer, i) => (
            <Tile
              key={offer.id}
              offer={offer}
              place={i}
              color={offer.id === selected?.id ? selected.color : undefined}
              onPick={() => onPick(offer)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
