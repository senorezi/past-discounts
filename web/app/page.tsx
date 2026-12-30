import { Suspense } from "react";
import Dashboard from "./_components/Dashboard";
import styles from "./_components/page.module.css";
import SiteHeader from "./_components/SiteHeader";

// Discounts. The header is the static shell; the dashboard reads the address
// (?stores=gap.com), which is runtime data, so it renders inside Suspense.
export default function Home() {
  return (
    <div className={styles.page}>
      <SiteHeader current="discounts" />
      <Suspense fallback={<p className={styles.empty}>Loading…</p>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
