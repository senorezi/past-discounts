import type { Metadata } from "next";
import Link from "next/link";
import { OWNER } from "@/lib/profile";
import { ABOUT, DISCOUNTS, PORTFOLIO_URL, PRIVACY, STORES } from "@/lib/routes";
import styles from "./site.module.css";
import "./globals.css";

// Every page: a slim line back to the portfolio, the page, and the footer. From
// 2026-12-16 until the site got its own address, a portfolio header and a Projects
// menu were around the page instead.
export const metadata: Metadata = {
  title: { default: "Past Discounts", template: "%s · Past Discounts" },
  description: "The best percentage discount each store advertised by email, week by week.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <a href="#content" className={styles.skip}>
          Skip to content
        </a>
        <p className={styles.byline}>
          A project by {OWNER.name} ·{" "}
          <a href={PORTFOLIO_URL} className={styles.bylineLink}>
            Portfolio <span aria-hidden="true">↗</span>
          </a>
        </p>
        <main id="content" tabIndex={-1} className={styles.main}>
          {children}
        </main>
        <footer className={styles.footer}>
          <p>Deals as advertised by email. Check the store&rsquo;s site for current terms.</p>
          <nav className={styles.footerLinks} aria-label="About Past Discounts">
            <Link href={DISCOUNTS}>Discounts</Link>
            <Link href={STORES}>Stores</Link>
            <Link href={ABOUT}>About</Link>
            <Link href={PRIVACY}>Privacy</Link>
          </nav>
        </footer>
      </body>
    </html>
  );
}
