"use client";

import { useState } from "react";
import type { CompanyWeek, DealContext, DealDetail, EmailDetail } from "@/core/domain/types";
import { formatDay, plural } from "@/lib/format";
import { conditionLabels, offerAmount, offerGuess, offerName, offerPills } from "@/lib/offer";
import styles from "./history.module.css";
import StoreName from "./StoreName";

const EMAILS_SHOWN = 3;
const PILLS_SHOWN = 4;

/** The sentence an offer came from, with the offer's own words marked. */
function Quote({ context }: { context: DealContext }) {
  return (
    <q>
      {context.before}
      <mark>{context.match}</mark>
      {context.after}
    </q>
  );
}

/** The email's best offer: how much, on what, and what it takes to get it. */
function BestOffer({ deal }: { deal: DealDetail }) {
  const name = offerName(deal);
  const guess = offerGuess(deal);
  return (
    <div className={styles.offer}>
      <p>
        <span className={styles.amount}>{offerAmount(deal)} off</span>
        {name && <span className={styles.offerName}> {name}</span>}
        {guess && <span className={styles.guess}> {guess}</span>}
        {!deal.upTo && <span className={styles.exact}> exact</span>}
      </p>
      {conditionLabels(deal.conditions).map((label) => (
        <span key={label} className={styles.pill}>
          {label}
        </span>
      ))}
    </div>
  );
}

/** The email's other offers, a few at first. */
function OtherOffers({ deals }: { deals: DealDetail[] }) {
  const [expanded, setExpanded] = useState(false);
  const pills = offerPills(deals);
  // One pill never hides behind a button of the same size.
  const long = pills.length > PILLS_SHOWN + 1;
  const shown = long && !expanded ? pills.slice(0, PILLS_SHOWN) : pills;
  return (
    <ul className={styles.pills} aria-label="Other offers in this email">
      {shown.map(({ amount, detail }) => (
        <li key={`${amount} ${detail}`} className={styles.pill}>
          <b>{amount}</b>
          {detail && ` ${detail}`}
        </li>
      ))}
      {long && (
        <li>
          <button
            type="button"
            className={styles.pillButton}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show fewer" : `Show ${plural(pills.length - PILLS_SHOWN, "more offer")}`}
          </button>
        </li>
      )}
    </ul>
  );
}

/**
 * One email: its best offer in a few words, subject, the day it arrived, and its other offers.
 * The sentences they were read from open in place; the best offer's is shown when the email
 * doesn't say what it's on. `action` follows (Best weeks puts a link to the week there).
 */
export function Email({ email, action }: { email: EmailDetail; action?: React.ReactNode }) {
  const [best, ...others] = email.deals;
  const unnamed = offerName(best) === null && best.context !== null;
  const quoted = (unnamed ? others : email.deals).filter((deal) => deal.context);
  return (
    <li className={styles.email}>
      <BestOffer deal={best} />
      <p className={styles.subject}>{email.subject || "(no subject)"}</p>
      <p className={styles.received}>Received {formatDay(email.day)}</p>
      {unnamed && (
        <p className={styles.sentence}>
          <Quote context={best.context!} />
        </p>
      )}
      {others.length > 0 && <OtherOffers deals={others} />}
      {quoted.length > 0 && (
        <details className={styles.source}>
          <summary>{unnamed ? "Text of the other offers" : "Email text"}</summary>
          <ul>
            {quoted.map((deal, i) => (
              <li key={i} className={styles.sentence}>
                <Quote context={deal.context!} />
              </li>
            ))}
          </ul>
        </details>
      )}
      {action}
    </li>
  );
}

function StoreEmails({ emails }: { emails: EmailDetail[] }) {
  const [expanded, setExpanded] = useState(false);
  const hidden = expanded ? 0 : emails.length - EMAILS_SHOWN;
  return (
    <>
      <ul className={styles.emails}>
        {(hidden > 0 ? emails.slice(0, EMAILS_SHOWN) : emails).map((email) => (
          <Email key={email.id} email={email} />
        ))}
      </ul>
      {hidden > 0 && (
        <button type="button" className={styles.textButton} onClick={() => setExpanded(true)}>
          Show {plural(hidden, "more email")}
        </button>
      )}
    </>
  );
}

/** The emails behind one week, best offer first, under each store's name when there's more than one. */
export default function WeekOffers({
  week,
  companies,
  single,
}: {
  /** The week shown; a new one closes "show more". */
  week: string;
  companies: (CompanyWeek & { href?: string })[];
  single: boolean;
}) {
  return companies.map((company) => (
    <div key={`${week}-${company.id}`} className={styles.storeEmails}>
      {!single && (
        <h4 className={styles.storeHead}>
          <StoreName {...company} />
        </h4>
      )}
      {company.emails.length > 0 ? (
        <StoreEmails emails={company.emails} />
      ) : (
        <p className={styles.noEmails}>No percentage discounts this week.</p>
      )}
    </div>
  ));
}
