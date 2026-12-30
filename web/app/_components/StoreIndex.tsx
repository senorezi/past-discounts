"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MIN_WEEKS_FOR_TYPICAL } from "@/core/domain/storeStats";
import type { Company, StoreRow } from "@/core/domain/types";
import { formatWeek, storeHref } from "@/lib/format";
import { firstDirection, sortStores, type SortDirection, type StoreSortKey } from "@/lib/storeTable";
import CompanyPicker from "./CompanyPicker";
import { getJson } from "./fetchJson";
import styles from "./page.module.css";
import StoreLogo from "./StoreLogo";

const COLUMNS: { key: StoreSortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Store", numeric: false },
  { key: "emails", label: "Emails", numeric: true },
  { key: "weeksWithDeal", label: "Weeks with a discount", numeric: true },
  { key: "typical", label: "Typical week", numeric: true },
  { key: "bestFlat", label: "Best exact", numeric: true },
  { key: "bestUpTo", label: "Best “up to”", numeric: true },
  { key: "lastDeal", label: "Latest", numeric: true },
];

const percent = (value: number | null) => (value === null ? "—" : `${value}%`);

/** A small drawn triangle for the sorted column; an empty slot of the same size for the others. */
function SortMark({ direction }: { direction: SortDirection | null }) {
  return (
    <svg className={styles.sortMark} width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
      {direction && <path d={direction === "ascending" ? "M4 1.5 7 6.5H1Z" : "M4 6.5 1 1.5h6Z"} fill="currentColor" />}
    </svg>
  );
}

/** /stores without a store: search for one, or compare every store in a sortable table. */
export default function StoreIndex() {
  const router = useRouter();
  const [rows, setRows] = useState<StoreRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: StoreSortKey; direction: SortDirection }>({
    key: "emails",
    direction: "descending",
  });

  useEffect(() => {
    const controller = new AbortController();
    getJson<StoreRow[]>("/api/stores", controller.signal)
      .then((body) => {
        setRows(body);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      });
    return () => controller.abort();
  }, []);

  // The picker searches the same stores the table lists.
  const companies: Company[] = useMemo(
    () => (rows ?? []).map((r) => ({ id: r.id, name: r.name, emails: r.emails })),
    [rows],
  );
  const sorted = useMemo(
    () => (rows ? sortStores(rows, sort.key, sort.direction) : []),
    [rows, sort],
  );

  const sortBy = (key: StoreSortKey) =>
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "ascending" ? "descending" : "ascending" }
        : { key, direction: firstDirection(key) },
    );

  return (
    <>
      <div className={styles.filters}>
        <CompanyPicker
          companies={companies}
          onPick={(c) => router.push(storeHref(c.id))}
          disabled={rows === null}
        />
      </div>

      <section className={styles.card} aria-labelledby="stores-all" aria-busy={rows === null}>
        <h2 id="stores-all" className={styles.cardTitle}>
          Every store
        </h2>
        <p className={styles.cardNote}>
          {rows ? `${rows.length} stores` : "Stores"} with a percentage discount this year or last. The weeks and
          percentages are this year&rsquo;s. Typical week is the middle of its weekly best discounts; it needs at
          least {MIN_WEEKS_FOR_TYPICAL} weeks with one.
        </p>

        {error && <p className={styles.error}>Couldn&rsquo;t load stores: {error}</p>}
        {!error && !rows && <p className={styles.empty}>Loading…</p>}

        {!error && rows && (
          <div className={`${styles.indexWrap} ${styles.cardBody}`}>
            <table className={`${styles.table} ${styles.indexTable}`}>
              <thead>
                <tr>
                  {COLUMNS.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={sort.key === col.key ? sort.direction : undefined}
                      className={col.numeric ? undefined : styles.textCell}
                    >
                      <button type="button" className={styles.sortButton} onClick={() => sortBy(col.key)}>
                        {/* The mark sits on the outer side, so the label lines up with the column's values. */}
                        {col.numeric && <SortMark direction={sort.key === col.key ? sort.direction : null} />}
                        {col.label}
                        {!col.numeric && <SortMark direction={sort.key === col.key ? sort.direction : null} />}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className={styles.textCell}>
                      <Link href={storeHref(r.id)} className={`${styles.storeLink} ${styles.withLogo}`}>
                        <StoreLogo id={r.id} name={r.name} />
                        {r.name}
                      </Link>
                    </th>
                    <td>{r.emails.toLocaleString("en-US")}</td>
                    <td>
                      {r.weeksWithDeal} <span className={styles.muted}>of {r.weeksSoFar}</span>
                    </td>
                    <td title={r.typical === null ? "Too few weeks with a discount to tell" : undefined}>
                      {percent(r.typical)}
                    </td>
                    <td>{percent(r.bestFlat)}</td>
                    <td>{percent(r.bestUpTo)}</td>
                    <td>{r.lastDeal ? formatWeek(r.lastDeal) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
