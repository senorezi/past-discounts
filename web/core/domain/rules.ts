// The dashboard's rules: which discount is a week's best, and how the emails
// behind a week are grouped.

import type { CompanyWeek, DealCategory, DealDetail, EmailDetail, StoreEmail, WeekPoint } from "./types";

/** Most companies one API request can ask for. The pages ask for one. */
export const MAX_COMPANIES = 5;

/** A week's best discount: the highest value; on a tie, an exact discount beats an "up to". */
export function isBetter(candidate: WeekPoint, current: WeekPoint | undefined): boolean {
  return (
    !current ||
    candidate.value > current.value ||
    (candidate.value === current.value && current.upTo && !candidate.upTo)
  );
}

/** Categories named in the email first, then those guessed from the sender; each alphabetically. */
export function sortCategories(categories: DealCategory[]): DealCategory[] {
  return [...categories].sort(
    (a, b) => Number(a.fromSender) - Number(b.fromSender) || a.key.localeCompare(b.key),
  );
}

export type WeekDealRow = DealDetail & { companyId: string; emailId: number; receivedAt: string; day: string; subject: string };

/** A deal for the response, field by field, so nothing else on the row reaches it. */
export function toDealDetail(row: DealDetail): DealDetail {
  return {
    value: row.value,
    upTo: row.upTo,
    rawText: row.rawText,
    context: row.context,
    inSubject: row.inSubject,
    scope: row.scope,
    items: row.items,
    categories: sortCategories(row.categories),
    conditions: row.conditions,
  };
}

/** An email with one deal (its best), for a store's highlights. */
export function toStoreEmail(row: WeekDealRow & { week: string }): StoreEmail {
  return {
    id: row.emailId,
    week: row.week,
    receivedAt: row.receivedAt,
    day: row.day,
    subject: row.subject,
    deals: [toDealDetail(row)],
  };
}

/**
 * Groups a week's deals by company, then by email. Rows must be sorted best
 * deal first, so each company's best email and each email's best deal come first.
 */
export function groupWeek(ids: string[], names: Map<string, string>, rows: WeekDealRow[]): CompanyWeek[] {
  const companies = new Map<string, CompanyWeek>(
    ids.map((id) => [id, { id, name: names.get(id) ?? id, emails: [] }]),
  );
  const emails = new Map<number, EmailDetail>();
  for (const row of rows) {
    const company = companies.get(row.companyId);
    if (!company) continue;
    let email = emails.get(row.emailId);
    if (!email) {
      email = { id: row.emailId, receivedAt: row.receivedAt, day: row.day, subject: row.subject, deals: [] };
      emails.set(row.emailId, email);
      company.emails.push(email);
    }
    email.deals.push(toDealDetail(row));
  }
  return ids.map((id) => companies.get(id)!);
}
