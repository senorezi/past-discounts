import type { Pool, QueryResultRow } from "pg";
import type {
  DealQuery,
  DiscountReadRepository,
  OffersQuery,
  TopEmailRow,
  TopEmailsQuery,
} from "../../core/application/ports";
import type { OfferRow } from "../../core/domain/history";
import type { WeekDealRow } from "../../core/domain/rules";
import type { StoreDealRow } from "../../core/domain/storeStats";
import type { Company } from "../../core/domain/types";
import { monthRange } from "../../core/domain/weeks";

// Traps when writing SQL here:
// - an alias loses its capitals unless it's quoted: AS "companyId";
// - count() is a bigint, which the driver returns as text: ::int;
// - the driver turns a date into a moment in this computer's time zone: DAY() writes it as text;
// - text sorts by the database's language: COLLATE "C" sorts by character code, the same everywhere.

/** A date column as YYYY-MM-DD. */
const DAY = (column: string) => `to_char(${column}, 'YYYY-MM-DD')`;

/** A deal with its email: the columns of WeekDealRow, with the context still in three parts. */
const DEAL_COLUMNS = `e.company_id AS "companyId", e.id AS "emailId",
  to_char(e.received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "receivedAt",
  ${DAY("e.local_date")} AS day, e.subject, d.value, d.is_up_to AS "upTo", d.raw_text AS "rawText",
  d.scope, d.items, d.in_subject AS "inSubject",
  d.context_before AS "before", d.context_match AS "match", d.context_after AS "after",
  (SELECT coalesce(json_agg(json_build_object('key', dc.category, 'fromSender', dc.from_sender)
                            ORDER BY dc.category COLLATE "C"), '[]')
   FROM deal_categories dc WHERE dc.deal_id = d.id) AS categories,
  ARRAY(SELECT condition FROM deal_conditions WHERE deal_id = d.id ORDER BY condition COLLATE "C") AS conditions`;

type RawDealRow = Omit<WeekDealRow, "context"> & { before: string | null; match: string | null; after: string | null };

function toDealRow(r: RawDealRow): WeekDealRow {
  return {
    companyId: r.companyId,
    emailId: r.emailId,
    receivedAt: r.receivedAt,
    day: r.day,
    subject: r.subject,
    value: r.value,
    upTo: r.upTo,
    rawText: r.rawText,
    context: r.match === null ? null : { before: r.before ?? "", match: r.match, after: r.after ?? "" },
    inSubject: r.inSubject,
    scope: r.scope,
    items: r.items,
    categories: r.categories,
    conditions: r.conditions,
  };
}

/** Reads the public database, which `tracker publish` rebuilds. Its connections can't change anything (pool.ts). */
export class PgDiscountReadRepository implements DiscountReadRepository {
  constructor(private readonly pool: Pool) {}

  private async all<T extends QueryResultRow>(sql: string, ...params: unknown[]): Promise<T[]> {
    return (await this.pool.query<T>(sql, params)).rows;
  }

  async timeZone(): Promise<string> {
    const [row] = await this.all<{ value: string }>("SELECT value FROM meta WHERE key = 'timezone'");
    if (!row) throw new Error("public database has no timezone; run `tracker publish`");
    return row.value;
  }

  async companies(since: string): Promise<Company[]> {
    const rows = await this.all<Company>(
      `SELECT c.id, c.name, count(DISTINCT e.id)::int AS emails
       FROM companies c
       JOIN emails e ON e.company_id = c.id
       JOIN deals d ON d.email_id = e.id
       WHERE d.kind = 'percent_off' AND e.local_date >= $1::date
       GROUP BY c.id, c.name
       ORDER BY c.id COLLATE "C"`,
      since,
    );
    return rows.sort((a, b) => b.emails - a.emails || a.name.localeCompare(b.name));
  }

  async years(companyIds: string[]): Promise<string[]> {
    if (companyIds.length === 0) return [];
    // Every published email has an offer.
    const rows = await this.all<{ year: string }>(
      `SELECT DISTINCT to_char(local_date, 'YYYY') AS year FROM emails WHERE company_id = ANY($1) ORDER BY year`,
      companyIds,
    );
    return rows.map((r) => r.year);
  }

  async offers(query: OffersQuery): Promise<OfferRow[]> {
    if (query.companyIds.length === 0) return [];
    return this.all<OfferRow>(
      `SELECT e.company_id AS "companyId", ${DAY("e.local_date")} AS "localDate", d.kind, d.value,
              d.is_up_to AS "upTo"
       FROM deals d JOIN emails e ON e.id = d.email_id
       WHERE e.company_id = ANY($1) AND e.local_date >= $2::date AND e.local_date < $3::date
       ORDER BY d.id`,
      query.companyIds,
      query.from,
      query.to,
    );
  }

  async details(query: DealQuery): Promise<WeekDealRow[]> {
    if (query.companyIds.length === 0) return [];
    const params: unknown[] = [query.companyIds];
    const where = ["d.kind = 'percent_off' AND d.value IS NOT NULL", "e.company_id = ANY($1)"];
    if (query.month !== undefined) {
      const { from, to } = monthRange(query.month);
      params.push(from, to);
      where.push(`e.local_date >= $${params.length - 1}::date AND e.local_date < $${params.length}::date`);
    }
    if (query.week !== undefined) {
      params.push(query.week);
      where.push(`e.week = $${params.length}::date`);
    }
    const rows = await this.all<RawDealRow>(
      `SELECT ${DEAL_COLUMNS}
       FROM deals d JOIN emails e ON e.id = d.email_id
       WHERE ${where.join(" AND ")}
       ORDER BY d.value DESC, d.is_up_to, e.received_at, d.id`,
      ...params,
    );
    return rows.map(toDealRow);
  }

  async storeDeals(since: string, companyId?: string): Promise<StoreDealRow[]> {
    return this.all<StoreDealRow>(
      `SELECT e.company_id AS "companyId", e.id AS "emailId", d.kind, ${DAY("e.week")} AS week,
              ${DAY("e.local_date")} AS "localDate", d.value, d.is_up_to AS "upTo"
       FROM deals d JOIN emails e ON e.id = d.email_id
       WHERE e.local_date >= $1::date${companyId === undefined ? "" : " AND e.company_id = $2"}
       ORDER BY d.id`,
      since,
      ...(companyId === undefined ? [] : [companyId]),
    );
  }

  async topEmails(query: TopEmailsQuery): Promise<TopEmailRow[]> {
    // The best deals are chosen first, so the text around a deal is only read for the few returned.
    const rows = await this.all<RawDealRow & { week: string }>(
      `WITH best AS (
         SELECT DISTINCT ON (e.week) d.id, d.value, d.is_up_to, e.received_at, e.id AS email_id
         FROM deals d JOIN emails e ON e.id = d.email_id
         WHERE e.company_id = $1 AND d.kind = $2 AND d.value IS NOT NULL
           AND e.local_date >= $3::date
           -- A dollar amount means little without its sentence ("$80 off a $400 order"), so one
           -- with neither a sentence nor a mention in the subject isn't highlighted.
           AND (d.kind <> 'amount_off' OR d.context_match IS NOT NULL OR d.in_subject)
         ORDER BY e.week, d.value DESC, d.is_up_to, e.received_at DESC, d.id
       ), top AS (
         SELECT * FROM best ORDER BY value DESC, is_up_to, received_at DESC, email_id DESC LIMIT $4
       )
       SELECT ${DEAL_COLUMNS}, ${DAY("e.week")} AS week
       FROM top JOIN deals d ON d.id = top.id JOIN emails e ON e.id = d.email_id
       ORDER BY d.value DESC, d.is_up_to, e.received_at DESC, e.id DESC`,
      query.companyId,
      query.kind,
      query.since,
      query.limit,
    );
    return rows.map((r) => ({ ...toDealRow(r), week: r.week }));
  }

  async recentDeals(from: string): Promise<TopEmailRow[]> {
    const rows = await this.all<RawDealRow & { week: string }>(
      `SELECT ${DEAL_COLUMNS}, ${DAY("e.week")} AS week
       FROM deals d JOIN emails e ON e.id = d.email_id
       WHERE d.kind = 'percent_off' AND d.value IS NOT NULL AND e.local_date >= $1::date
       ORDER BY d.value DESC, d.is_up_to, e.received_at DESC, d.id`,
      from,
    );
    return rows.map((r) => ({ ...toDealRow(r), week: r.week }));
  }
}
