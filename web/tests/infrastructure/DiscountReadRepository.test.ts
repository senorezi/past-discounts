// The website's queries, on tables built by the scraper's migrations.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DiscountReadRepository } from "@/core/application/ports";
import { PgDiscountReadRepository } from "@/infrastructure/postgres/PgDiscountReadRepository";
import { openPool } from "@/infrastructure/postgres/pool";
import { postgresDatabase, type TestDatabase } from "../support/databases";

const SEED = `
  INSERT INTO meta VALUES ('schema_version', '1'), ('timezone', 'America/New_York');
  INSERT INTO companies VALUES ('gap.com', 'Gap', 3), ('allegiant.com', 'Allegiant', 1), ('old.com', 'Old', 1);
  INSERT INTO emails VALUES
    (1, 'gap.com',       '2026-01-06T15:00:00Z', '2026-01-06', '2026-01-05', 'Sale on now'),
    (2, 'gap.com',       '2026-01-07T15:00:00Z', '2026-01-07', '2026-01-05', 'Up to 60% off'),
    (3, 'gap.com',       '2026-01-13T15:00:00Z', '2026-01-13', '2026-01-12', 'Free shipping'),
    (4, 'allegiant.com', '2026-01-06T15:00:00Z', '2026-01-06', '2026-01-05', 'Fares from $49'),
    (5, 'old.com',       '2025-12-20T15:00:00Z', '2025-12-20', '2025-12-15', 'Last year');
  INSERT INTO deals VALUES
    (10, 1, 'percent_off',   40,   FALSE, '40% off',       'sitewide', NULL,      TRUE, 'Take ', '40% off', ' everything'),
    (11, 1, 'percent_off',   30,   FALSE, '30% off',       'category', 'jeans',   FALSE, NULL, NULL, NULL),
    (12, 2, 'percent_off',   60,   TRUE, 'up to 60% off', 'sale',     NULL,      TRUE, NULL, NULL, NULL),
    (13, 3, 'free_shipping', NULL, FALSE, 'free shipping', NULL,       NULL,      TRUE, NULL, NULL, NULL),
    (14, 4, 'percent_off',   50,   FALSE, '50% off',       'sitewide', NULL,      FALSE, NULL, NULL, NULL),
    (15, 5, 'percent_off',   12.5,   FALSE, '12.5% off',       NULL,       NULL,      TRUE, NULL, NULL, NULL),
    (16, 3, 'percent_off',   40,   FALSE, '40% off',       NULL,       NULL,      FALSE, NULL, NULL, NULL),
    (17, 3, 'amount_off',    25,   FALSE, '$25 off',       NULL,       NULL,      FALSE, 'Get ', '$25 off', ' $100'),
    (18, 1, 'amount_off',    10,   FALSE, '$10 off',       NULL,       NULL,      FALSE, NULL, NULL, NULL);
  INSERT INTO deal_categories VALUES (11, 'apparel', FALSE), (12, 'apparel', TRUE), (12, 'shoes', FALSE), (14, 'travel', FALSE);
  INSERT INTO deal_conditions VALUES (12, 'code'), (12, 'app');
`;

const since = "2026-01-01";

describe("PgDiscountReadRepository", () => {
  let db: TestDatabase;
  let repo: DiscountReadRepository;
  beforeAll(async () => {
    db = await postgresDatabase(SEED);
    repo = db.repo;
  }, 30_000);
  afterAll(() => db.drop());

  it("reads the time zone", async () => {
    expect(await repo.timeZone()).toBe("America/New_York");
  });

  it("lists companies with percentage discounts since a date, most emails first", async () => {
    expect(await repo.companies(since)).toEqual([
      { id: "gap.com", name: "Gap", emails: 3 },
      { id: "allegiant.com", name: "Allegiant", emails: 1 },
    ]);
  });

  it("lists the years these stores have any offer in, oldest first", async () => {
    expect(await repo.years(["gap.com"])).toEqual(["2026"]);
    expect(await repo.years(["gap.com", "old.com"])).toEqual(["2025", "2026"]);
    expect(await repo.years([])).toEqual([]);
  });

  it("reads offers of every kind between two dates", async () => {
    const query = { companyIds: ["gap.com", "old.com"], from: "2026-01-01", to: "2026-01-13" };
    const rows = await repo.offers(query);
    // Jan 13 is outside: the end isn't included. old.com's email was last year.
    expect(rows.map((r) => [r.localDate, r.kind, r.value, r.upTo]).sort()).toEqual([
      ["2026-01-06", "amount_off", 10, false],
      ["2026-01-06", "percent_off", 30, false],
      ["2026-01-06", "percent_off", 40, false],
      ["2026-01-07", "percent_off", 60, true],
    ]);
    expect(rows.find((r) => r.value === 40)).toMatchObject({ companyId: "gap.com" });
    expect((await repo.offers({ ...query, from: "2025-01-01", to: "2026-01-01" })).map((r) => r.companyId)).toEqual(["old.com"]);
  });

  it("reads a week's details best first, with context and categories", async () => {
    const rows = await repo.details({ companyIds: ["gap.com"], week: "2026-01-05" });
    expect(rows.map((r) => r.value)).toEqual([60, 40, 30]);
    expect(rows[1]).toMatchObject({
      emailId: 1,
      subject: "Sale on now",
      scope: "sitewide",
      inSubject: true,
      context: { before: "Take ", match: "40% off", after: " everything" },
    });
    expect(rows[0].context).toBeNull();
    expect(rows[0].categories).toEqual(expect.arrayContaining([
      { key: "apparel", fromSender: true },
      { key: "shoes", fromSender: false },
    ]));
    expect(rows[2].items).toBe("jeans");
    expect(rows.map((r) => r.conditions)).toEqual([["app", "code"], [], []]);
  });

  it("reads a month's details by the day each email arrived", async () => {
    const query = { companyIds: ["gap.com", "old.com"] };
    expect((await repo.details({ ...query, month: "2026-01" })).map((r) => r.emailId)).toEqual([2, 1, 3, 1]);
    expect((await repo.details({ ...query, month: "2025-12" })).map((r) => [r.companyId, r.value])).toEqual([["old.com", 12.5]]);
    expect(await repo.details({ ...query, month: "2026-02" })).toEqual([]);
  });

  it("reads only the week's days in the month when given both", async () => {
    const query = { companyIds: ["gap.com"], week: "2026-01-05" };
    expect((await repo.details({ ...query, month: "2026-01" })).map((r) => [r.emailId, r.day])).toEqual([
      [2, "2026-01-07"],
      [1, "2026-01-06"],
      [1, "2026-01-06"],
    ]);
    expect(await repo.details({ ...query, month: "2026-02" })).toEqual([]);
  });

  it("reads every deal of one store, or of all stores, since a date", async () => {
    const gap = await repo.storeDeals(since, "gap.com");
    expect(gap.map((r) => [r.emailId, r.kind, r.value, r.upTo, r.week, r.localDate]).sort()).toEqual([
      [1, "amount_off", 10, false, "2026-01-05", "2026-01-06"],
      [1, "percent_off", 30, false, "2026-01-05", "2026-01-06"],
      [1, "percent_off", 40, false, "2026-01-05", "2026-01-06"],
      [2, "percent_off", 60, true, "2026-01-05", "2026-01-07"],
      [3, "amount_off", 25, false, "2026-01-12", "2026-01-13"],
      [3, "free_shipping", null, false, "2026-01-12", "2026-01-13"],
      [3, "percent_off", 40, false, "2026-01-12", "2026-01-13"],
    ]);
    expect(new Set((await repo.storeDeals(since)).map((r) => r.companyId))).toEqual(new Set(["gap.com", "allegiant.com"]));
  });

  it("reads each week's best deal once, best first, newer weeks winning a tie", async () => {
    const query = { companyId: "gap.com", since, kind: "percent_off" as const, limit: 5 };
    // Emails 1 and 2 share a week; email 2's "up to 60%" is that week's best.
    expect((await repo.topEmails(query)).map((r) => [r.emailId, r.value, r.upTo, r.week])).toEqual([
      [2, 60, true, "2026-01-05"],
      [3, 40, false, "2026-01-12"],
    ]);
    const [travel] = await repo.topEmails({ ...query, companyId: "allegiant.com" });
    expect(travel).toMatchObject({ subject: "Fares from $49", scope: "sitewide", rawText: "50% off", context: null });
    expect((await repo.topEmails({ ...query, limit: 1 })).map((r) => r.emailId)).toEqual([2]);
    // "$10 off" in email 1 has no sentence and isn't in the subject, so it isn't highlighted.
    expect((await repo.topEmails({ ...query, kind: "amount_off" })).map((r) => [r.emailId, r.rawText, r.context?.after])).toEqual([
      [3, "$25 off", " $100"],
    ]);
  });

  it("reads every store's percentage discounts since a date, with their emails", async () => {
    expect((await repo.recentDeals("2026-01-07")).map((r) => [r.companyId, r.emailId, r.value, r.upTo, r.week])).toEqual([
      ["gap.com", 2, 60, true, "2026-01-05"],
      ["gap.com", 3, 40, false, "2026-01-12"],
    ]);
    expect((await repo.recentDeals("2026-01-01")).map((r) => [r.companyId, r.value])).toEqual([
      ["gap.com", 60],
      ["allegiant.com", 50],
      ["gap.com", 40],
      ["gap.com", 40],
      ["gap.com", 30],
    ]);
  });

  it("returns nothing for no companies", async () => {
    expect(await repo.offers({ companyIds: [], from: since, to: "2027-01-01" })).toEqual([]);
    expect(await repo.details({ companyIds: [], week: "2026-01-05" })).toEqual([]);
  });

  it("can't write to the database", async () => {
    await expect(db.pool.query("DELETE FROM deal_categories")).rejects.toThrow(/read-only/i);
    const { rows } = await db.pool.query("SELECT count(*)::int AS n FROM deal_categories");
    expect(rows).toEqual([{ n: 4 }]);
  });

  it("writes times, dates and numbers the way the pages expect", async () => {
    const [row] = await repo.details({ companyIds: ["old.com"], month: "2025-12" });
    expect(row).toMatchObject({ receivedAt: "2025-12-20T15:00:00Z", day: "2025-12-20", emailId: 5, value: 12.5, upTo: false });
  });

  it("lists an email's categories and conditions in alphabetical order", async () => {
    const [row] = await repo.recentDeals("2026-01-07");
    expect(row.categories.map((c) => c.key)).toEqual(["apparel", "shoes"]);
    expect(row.conditions).toEqual(["app", "code"]);
  });
});

describe("a database that isn't there", () => {
  it("rejects, rather than throws", async () => {
    const pool = openPool("postgresql://nobody@127.0.0.1:1/none");
    await expect(new PgDiscountReadRepository(pool).timeZone()).rejects.toThrow();
    await pool.end();
  });
});
