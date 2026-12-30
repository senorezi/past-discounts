import type { Metadata } from "next";
import Link from "next/link";
import { DISCOUNTS } from "@/lib/routes";
import styles from "../_components/page.module.css";

export const metadata: Metadata = { title: "About" };

export default function About() {
  return (
    <div className={`${styles.page} ${styles.prose}`}>
      <h1 className={styles.title}>About</h1>
      <p>
        Stores send promotional emails all year. Past Discounts reads them, finds the percentage discounts they advertise
        (&ldquo;40% off sitewide&rdquo;, &ldquo;up to 60% off sale styles&rdquo;) and charts the best one each store
        offered, month by month and week by week, so you can see when a store discounts most, how often, and how deep it
        goes.
      </p>

      <h2>Where the data comes from</h2>
      <p>
        One mailbox, subscribed to store newsletters. Once a day a script reads the new promotional emails, picks out the
        discounts with fixed rules, and publishes the result here. Only marketing email is used, and only stores that
        sent at least a few emails are shown.
      </p>

      <h2>What it can get wrong</h2>
      <ul>
        <li>
          The discounts are read from the email&rsquo;s wording, not from the store&rsquo;s site. An offer may have
          excluded items, needed a code or a membership, or ended early. Labels such as &ldquo;With code&rdquo; and
          &ldquo;Store card&rdquo; show the conditions that were found, not every one there is.
        </li>
        <li>
          What an offer applies to (&ldquo;Sitewide&rdquo;, &ldquo;Women&rsquo;s shoes&rdquo; and so on) is a guess from
          the wording; &ldquo;Email text&rdquo; shows the sentence it came from.
          &ldquo;Probably&rdquo; means the offer didn&rsquo;t say, and it&rsquo;s what the store usually sells.
        </li>
        <li>
          Only percentages are charted. A store&rsquo;s page also lists its dollar-off offers, with the sentence each
          came from, and counts free shipping and buy-one-get-one emails. Gifts with purchase aren&rsquo;t picked up.
        </li>
        <li>If a store didn&rsquo;t email, that time shows no offers on record, even if it had a sale.</li>
      </ul>
      <h2>Reading a store&rsquo;s page</h2>
      <ul>
        <li>
          <strong>Typical week:</strong> line up the store&rsquo;s best discount from every week that had one, and take
          the one in the middle. Half its weeks were at least that good.
        </li>
        <li>
          <strong>How often it reached each level:</strong> for 10%, 20% and so on, how many weeks&rsquo; best offer
          was at least that much. &ldquo;30% or more: 35 of 49&rdquo; means 30% off came along in 35 weeks.
        </li>
        <li>
          Both need at least 5 weeks with a discount. With fewer, the page says there&rsquo;s too little to tell.
        </li>
        <li>
          <strong>Biggest offers this week</strong> on the Discounts tab lists the highest percentages of the last 7 days, one
          per store. Open a store to see whether a big number is that store&rsquo;s normal.
        </li>
        <li>
          It&rsquo;s one year of emails, so a month-by-month pattern is this year&rsquo;s, not a promise about next
          year.
        </li>
      </ul>

      <p>
        Weeks start on Monday, Eastern time. Past Discounts isn&rsquo;t affiliated with any store shown. Store names and
        logos belong to their owners and only identify the stores.
      </p>

      <p>
        <Link href={DISCOUNTS}>Back to the dashboard</Link>
      </p>
    </div>
  );
}
