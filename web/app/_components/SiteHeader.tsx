import Link from "next/link";
import { DISCOUNTS, STORES } from "@/lib/routes";
import styles from "./page.module.css";

const TABS = [
  {
    key: "discounts",
    href: DISCOUNTS,
    label: "Discounts",
    subtitle:
      "An application that parses my emails for discount offers from companies. Stores data into a database to provide a historical track record of discounts.",
  },
  {
    key: "stores",
    href: STORES,
    label: "Stores",
    subtitle:
      "How often each store emailed a percentage discount since Jan 1, how deep it usually went, and where an offer falls.",
  },
] as const;

/** The site's title, the current tab's one-line purpose, and the Discounts / Stores tabs. */
export default function SiteHeader({ current }: { current: (typeof TABS)[number]["key"] }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Past Discounts</h1>
      <p className={styles.subtitle}>{TABS.find((t) => t.key === current)!.subtitle}</p>
      <nav className={styles.tabs} aria-label="Views">
        {TABS.map((tab) => (
          <Link key={tab.key} href={tab.href} aria-current={tab.key === current ? "page" : undefined}>
            {tab.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
