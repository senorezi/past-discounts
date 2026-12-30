import { Suspense } from "react";
import styles from "../_components/page.module.css";
import SiteHeader from "../_components/SiteHeader";
import StoreIndex from "../_components/StoreIndex";

// /stores: pick a store.
export default function StoresPage() {
  return (
    <div className={styles.page}>
      <SiteHeader current="stores" />
      <Suspense fallback={<p className={styles.empty}>Loading…</p>}>
        <StoreIndex />
      </Suspense>
    </div>
  );
}
