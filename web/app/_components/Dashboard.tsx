"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { Company } from "@/core/domain/types";
import { discountsHref, parseStores } from "@/lib/discountsQuery";
import { parseHistoryView, withHistoryView, type HistoryView } from "@/lib/historyView";
import { storeHref } from "@/lib/format";
import { SERIES_COLORS, useColorScheme } from "@/lib/palette";
import CompanyPicker from "./CompanyPicker";
import DiscountHistory from "./DiscountHistory";
import { getJson } from "./fetchJson";
import styles from "./page.module.css";
import Standouts, { useStandouts } from "./Standouts";

/** Changes the address without adding to the history, so the Back button leaves the page. */
function show(storeId: string, view: HistoryView) {
  window.history.replaceState(null, "", withHistoryView(discountsHref(storeId), view));
}

export default function Dashboard() {
  const color = SERIES_COLORS[useColorScheme()][0];
  // The address holds the store and the history's place (DiscountHistory changes that one), so a reload
  // or a shared link shows the same thing.
  const searchParams = useSearchParams();
  const view = parseHistoryView(searchParams);
  const [companies, setCompanies] = useState<Company[] | null>(null);
  // The offer a store was picked by, whose week opens: a tile's, or the week's biggest when the page opened.
  const [offer, setOffer] = useState<{ id: string; day: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const standouts = useStandouts();

  const find = (id?: string) => companies?.find((c) => c.id === id);
  // The first store in the address that we know, or else the one with the week's biggest offer.
  const named = parseStores(searchParams.get("stores")).map(find).find(Boolean);
  const top = standouts.body?.offers[0];
  if (companies && !named && !offer && top) setOffer({ id: top.id, day: top.email.day });
  const store = named ?? find(offer?.id);
  const loading = !companies || (!store && !standouts.body && !standouts.failed);

  useEffect(() => {
    getJson<Company[]>("/api/companies")
      .then(setCompanies)
      .catch((err: Error) => setError(err.message));
  }, []);

  // Name the store in the address when it doesn't, or names more than one.
  useEffect(() => {
    if (store && searchParams.get("stores") !== store.id) show(store.id, parseHistoryView(searchParams));
  }, [store, searchParams]);

  return (
    <>
      <Standouts
        standouts={standouts}
        selected={store && { id: store.id, color }}
        onPick={({ id, email }) => {
          setOffer({ id, day: email.day });
          show(id, {});
        }}
      />

      <div className={styles.filters}>
        <CompanyPicker
          companies={companies ?? []}
          selected={store && { ...store, color }}
          // Another store opens on the same year, as on the store page.
          onPick={({ id }) => {
            setOffer(null);
            show(id, { year: view.year });
          }}
          disabled={companies === null}
        />
      </div>

      {error ? (
        <section className={styles.card}>
          <p className={styles.error}>Couldn&rsquo;t load the stores. {error}</p>
        </section>
      ) : store ? (
        <DiscountHistory
          stores={[{ id: store.id, name: store.name, color, href: storeHref(store.id) }]}
          offer={offer?.id === store.id ? offer : undefined}
        />
      ) : (
        <section className={styles.card}>
          <p className={styles.empty}>{loading ? "Loading…" : "Pick a store to see when it discounts most."}</p>
        </section>
      )}
    </>
  );
}
