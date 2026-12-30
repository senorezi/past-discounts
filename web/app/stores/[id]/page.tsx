import { Suspense } from "react";
import styles from "../../_components/page.module.css";
import SiteHeader from "../../_components/SiteHeader";
import StoreView from "../../_components/StoreView";

/** The store's domain from the URL; a malformed escape is passed on as-is, and the API rejects it. */
function storeId(segment: string): string {
  try {
    return decodeURIComponent(segment).toLowerCase();
  } catch {
    return segment.toLowerCase();
  }
}

// /stores/gap.com: one store's year. The header is the static shell; the store
// is runtime data (params), so it renders inside Suspense.
export default function StorePage({ params }: PageProps<"/stores/[id]">) {
  return (
    <div className={styles.page}>
      <SiteHeader current="stores" />
      <Suspense fallback={<p className={styles.empty}>Loading…</p>}>
        {params.then(({ id }) => (
          <StoreView key={id} companyId={storeId(id)} />
        ))}
      </Suspense>
    </div>
  );
}
