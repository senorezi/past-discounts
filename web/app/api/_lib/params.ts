// Query-string validation for the API routes. Anything that doesn't parse is a 400.
// (Folders starting with "_" aren't routes.)

import { z } from "zod";
import { MAX_COMPANIES } from "@/core/domain/rules";
import { isIsoDate, isIsoMonth } from "@/core/domain/weeks";

const DOMAIN = /^[a-z0-9.-]{1,100}$/;

const companyIds = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  )
  .pipe(
    z
      .array(z.string().regex(DOMAIN, "companies must be domains, such as gap.com"))
      .max(MAX_COMPANIES, `Pick at most ${MAX_COMPANIES} companies.`),
  );

const companyId = z
  .string("company is required, such as company=gap.com")
  .transform((value) => value.trim().toLowerCase())
  .pipe(z.string().regex(DOMAIN, "company must be a domain, such as gap.com"));

const week = z.string().refine(isIsoDate, "week must be a date written YYYY-MM-DD (a Monday).");
const month = z.string().refine(isIsoMonth, "month must be written YYYY-MM, such as 2026-11.");

const year = z.string().regex(/^\d{4}$/, "year must be written YYYY, such as 2026.");

/** A year of history; without one, the newest on record. */
export const HistoryQuery = z.object({ companies: companyIds, year: year.optional() });

/**
 * The emails of one week (week=2026-11-30), one month (month=2026-11), or, with both, the week's
 * days in that month (week=2026-11-30&month=2026-11 is Nov 30 alone).
 */
export const DetailsQuery = z
  .object({ companies: companyIds, week: week.optional(), month: month.optional() })
  .refine((q) => q.week !== undefined || q.month !== undefined, "Give a week, a month, or both.")
  .transform(({ week, month, ...rest }) => ({
    ...rest,
    ...(week === undefined ? { month: month! } : month === undefined ? { week } : { week, month }),
  }));

export const StoreQuery = z.object({ company: companyId });

/** URLSearchParams -> a plain object; a parameter given twice keeps its first value. */
export function paramsOf(searchParams: URLSearchParams): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of searchParams) if (!(key in out)) out[key] = value;
  return out;
}
