import type { Metadata } from "next";
import Link from "next/link";
import { DISCOUNTS } from "@/lib/routes";
import styles from "../_components/page.module.css";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div className={`${styles.page} ${styles.prose}`}>
      <h1 className={styles.title}>Privacy</h1>

      <h2>Your visit</h2>
      <p>
        There are no accounts, no ads, no analytics and no cookies. The store and month you&rsquo;re looking at are
        kept in the page&rsquo;s address, not saved about you.
      </p>
      <p>
        Like any website, the server and its network provider (Cloudflare) see your IP address and the pages you ask
        for. Those logs are used only to keep the site running and to stop abuse, and are deleted after a short time.
      </p>

      <h2>The emails</h2>
      <p>
        The deals come from promotional emails that stores sent to a mailbox subscribed to store newsletters. Before
        anything is published, the subject lines and excerpts are scrubbed of names, email addresses, and card, order and
        account numbers, and excerpts that look like a receipt or a form are left out. The full emails are never
        published.
      </p>

      <p>
        <Link href={DISCOUNTS}>Back to the dashboard</Link>
      </p>
    </div>
  );
}
