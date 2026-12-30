import { describe, expect, it } from "vitest";
import type {
  DealQuery,
  DiscountReadRepository,
  OffersQuery,
  TopEmailRow,
  TopEmailsQuery,
} from "@/core/application/ports";
import type { OfferRow } from "@/core/domain/history";
import type { WeekDealRow } from "@/core/domain/rules";
import type { StoreDealRow } from "@/core/domain/storeStats";
import { makeUseCases } from "@/core/application/useCases";
import type { Company } from "@/core/domain/types";

/** An in-memory repository: returns fixed rows and records what it was asked. */
class FakeRepository implements DiscountReadRepository {
  calls: { method: string; args: unknown[] }[] = [];
  timeZoneReads = 0;
  constructor(
    private readonly data: {
      companies?: Company[];
      years?: Record<string, string[]>;
      offers?: OfferRow[];
      details?: WeekDealRow[];
      storeDeals?: StoreDealRow[];
      topEmails?: Partial<Record<TopEmailsQuery["kind"], TopEmailRow[]>>;
      recentDeals?: TopEmailRow[];
    } = {},
  ) {}
  private log(method: string, ...args: unknown[]) {
    this.calls.push({ method, args });
  }
  async timeZone() {
    this.timeZoneReads += 1;
    return "America/New_York";
  }
  async companies(since: string) {
    this.log("companies", since);
    return this.data.companies ?? [];
  }
  async years(companyIds: string[]) {
    const years = this.data.years;
    return years ? [...new Set(companyIds.flatMap((id) => years[id] ?? []))].sort() : ["2026"];
  }
  async offers(query: OffersQuery) {
    this.log("offers", query);
    return this.data.offers ?? [];
  }
  async details(query: DealQuery) {
    this.log("details", query);
    return this.data.details ?? [];
  }
  async storeDeals(since: string, companyId?: string) {
    this.log("storeDeals", since, companyId);
    return (this.data.storeDeals ?? []).filter((r) => companyId === undefined || r.companyId === companyId);
  }
  async topEmails(query: TopEmailsQuery) {
    this.log("topEmails", query);
    return (this.data.topEmails?.[query.kind] ?? []).slice(0, query.limit);
  }
  async recentDeals(from: string) {
    this.log("recentDeals", from);
    return this.data.recentDeals ?? [];
  }
}

// 02:00 UTC on Jan 13 is still Jan 12 (a Monday) in New York.
const clock = { now: () => new Date("2026-01-13T02:00:00Z") };

const offer = (over: Partial<OfferRow>): OfferRow => ({
  companyId: "gap.com",
  localDate: "2026-01-06",
  kind: "percent_off",
  value: 30,
  upTo: false,
  ...over,
});

const detail = (over: Partial<WeekDealRow>): WeekDealRow => ({
  companyId: "gap.com",
  emailId: 1,
  receivedAt: "2026-01-06T15:00:00Z",
  day: "2026-01-06",
  subject: "Sale",
  value: 30,
  upTo: false,
  rawText: "30% off",
  context: null,
  inSubject: true,
  scope: null,
  items: null,
  categories: [],
  conditions: [],
  ...over,
});

describe("getCompanies", () => {
  it("asks for this year and last, in the site's time zone", async () => {
    const repo = new FakeRepository();
    const useCases = makeUseCases(repo, { now: () => new Date("2026-01-01T03:00:00Z") }); // Dec 31 in New York
    await useCases.getCompanies();
    expect(repo.calls).toEqual([{ method: "companies", args: ["2024-01-01"] }]);
  });
});

describe("getHistory", () => {
  const companies = [{ id: "gap.com", name: "Gap", emails: 9 }];
  const query = { companyIds: ["gap.com"] };

  it("returns the newest year's months and weeks, with today and the years to choose from", async () => {
    const repo = new FakeRepository({
      companies,
      years: { "gap.com": ["2025", "2026"], "other.com": ["2024"] },
      offers: [offer({ value: 30 }), offer({ value: 50, upTo: true }), offer({ value: 20, localDate: "2026-01-12" })],
    });
    expect(await makeUseCases(repo, clock).getHistory(query)).toEqual({
      year: "2026",
      years: ["2025", "2026"],
      today: "2026-01-12",
      stores: [
        {
          id: "gap.com",
          name: "Gap",
          months: { "2026-01": { value: 50, upTo: true } },
          weeks: { "2026-01-05": { value: 50, upTo: true }, "2026-01-12": { value: 20, upTo: false } },
        },
      ],
    });
    expect(repo.calls.find((c) => c.method === "offers")?.args[0]).toEqual({
      companyIds: ["gap.com"],
      from: "2026-01-01",
      to: "2027-01-01",
    });
  });

  it("reads only the year asked for", async () => {
    const repo = new FakeRepository({ companies, years: { "gap.com": ["2025", "2026"] } });
    const result = await makeUseCases(repo, clock).getHistory({ ...query, year: "2025" });
    expect(result.year).toBe("2025");
    expect(repo.calls).toEqual([
      { method: "companies", args: ["2025-01-01"] },
      { method: "offers", args: [{ companyIds: ["gap.com"], from: "2025-01-01", to: "2026-01-01" }] },
    ]);
  });

  it("in January, opens on the newest year these stores have offers in", async () => {
    const january = { now: () => new Date("2027-01-02T17:00:00Z") };
    const years = { "gap.com": ["2026"], "early.com": ["2026", "2027"] };
    const useCases = makeUseCases(new FakeRepository({ companies, years }), january);
    // Another store already emailed in 2027; that doesn't push Gap into an empty year.
    expect(await useCases.getHistory(query)).toMatchObject({ year: "2026", years: ["2026"], today: "2027-01-02" });
    expect(await useCases.getHistory({ ...query, companyIds: ["gap.com", "early.com"] })).toMatchObject({
      year: "2027",
      years: ["2026", "2027"],
    });
  });

  it("falls back to the newest year for an unknown one, and to this year with nothing on record", async () => {
    expect((await makeUseCases(new FakeRepository({ companies }), clock).getHistory({ ...query, year: "1999" })).year).toBe("2026");
    expect((await makeUseCases(new FakeRepository({ years: {} }), clock).getHistory(query)).year).toBe("2026");
  });

  it("shows a month with offers but no percentage as null, not as no record", async () => {
    const repo = new FakeRepository({ companies, offers: [offer({ kind: "free_shipping", value: null })] });
    const [store] = (await makeUseCases(repo, clock).getHistory(query)).stores;
    expect(store.months).toEqual({ "2026-01": null });
  });

  it("keeps the companies in the order asked for, with nothing on record for quiet ones", async () => {
    const repo = new FakeRepository({ companies, offers: [offer({})] });
    const result = await makeUseCases(repo, clock).getHistory({ ...query, companyIds: ["quiet.com", "gap.com"] });
    expect(result.stores.map((s) => [s.id, s.name, Object.keys(s.months).length])).toEqual([
      ["quiet.com", "quiet.com", 0],
      ["gap.com", "Gap", 1],
    ]);
  });

  it("doesn't read offers when no company is picked", async () => {
    const repo = new FakeRepository();
    expect((await makeUseCases(repo, clock).getHistory({ ...query, companyIds: [] })).stores).toEqual([]);
    expect(repo.calls).toEqual([]);
  });
});

describe("getDetails", () => {
  it("groups the week's deals by company and email", async () => {
    const repo = new FakeRepository({
      companies: [{ id: "gap.com", name: "Gap", emails: 9 }],
      details: [detail({ emailId: 2, value: 50 }), detail({ emailId: 1, value: 30 })],
    });
    const result = await makeUseCases(repo, clock).getDetails({
      companyIds: ["gap.com"],
      week: "2026-01-05",
    });
    expect(result).toMatchObject({ period: "week", key: "2026-01-05" });
    expect(result.companies).toHaveLength(1);
    expect(result.companies[0].name).toBe("Gap");
    expect(result.companies[0].emails.map((e) => e.id)).toEqual([2, 1]);
    expect(repo.calls.find((c) => c.method === "details")?.args[0]).toEqual({
      companyIds: ["gap.com"],
      week: "2026-01-05",
    });
  });

  it("asks for a month when given one", async () => {
    const repo = new FakeRepository({ details: [detail({})] });
    const result = await makeUseCases(repo, clock).getDetails({
      companyIds: ["gap.com"],
      month: "2026-01",
    });
    expect(result).toMatchObject({ period: "month", key: "2026-01" });
    expect(repo.calls.find((c) => c.method === "details")?.args[0]).toMatchObject({ month: "2026-01" });
  });

  it("asks for a week's days in one month when given both, using that month's year", async () => {
    const repo = new FakeRepository({ details: [detail({})] });
    const result = await makeUseCases(repo, clock).getDetails({
      companyIds: ["gap.com"],
      week: "2024-12-30",
      month: "2025-01",
    });
    expect(result).toMatchObject({ period: "week", key: "2024-12-30" });
    expect(result.companies[0].emails[0].day).toBe("2026-01-06");
    expect(repo.calls.find((c) => c.method === "details")?.args[0]).toMatchObject({ week: "2024-12-30", month: "2025-01" });
    // Named from last year on, so a store with nothing in the period keeps its name.
    expect(repo.calls.find((c) => c.method === "companies")?.args).toEqual(["2025-01-01"]);
  });
});

describe("getStoreProfile", () => {
  // Mar 4, 2026 in New York: weeks Dec 29 through Mar 2 (10 weeks), months Jan through Mar.
  const march = { now: () => new Date("2026-03-04T17:00:00Z") };
  const companies = [{ id: "gap.com", name: "Gap", emails: 9 }];
  const deal = (over: Partial<StoreDealRow>): StoreDealRow => ({
    companyId: "gap.com",
    emailId: 1,
    kind: "percent_off",
    week: "2026-01-05",
    localDate: "2026-01-06",
    value: 30,
    upTo: false,
    ...over,
  });
  const top = (over: Partial<TopEmailRow>): TopEmailRow => ({ ...detail({}), week: "2026-01-05", ...over });

  it("keeps a store that only had discounts last year, with this year's figures empty", async () => {
    const january = { now: () => new Date("2027-01-02T17:00:00Z") };
    const repo = new FakeRepository({ companies });
    const profile = await makeUseCases(repo, january).getStoreProfile({ companyId: "gap.com" });
    expect(profile).toMatchObject({ name: "Gap", weeksSoFar: 1, weeksWithDeal: 0, bestFlat: null, typical: null });
    expect(repo.calls.find((c) => c.method === "companies")?.args).toEqual(["2026-01-01"]);
    expect(repo.calls.find((c) => c.method === "storeDeals")?.args).toEqual(["2027-01-01", "gap.com"]);
  });

  it("returns null for a store with no percentage discount this year or last", async () => {
    const repo = new FakeRepository({ companies });
    expect(await makeUseCases(repo, march).getStoreProfile({ companyId: "nobody.com" })).toBeNull();
    expect(repo.calls.map((c) => c.method)).not.toContain("storeDeals");
  });

  it("sums up the store's year and asks only for its deals", async () => {
    const weeks = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-02-09", "2026-02-16"];
    const repo = new FakeRepository({
      companies,
      storeDeals: [
        ...weeks.map((week, i) => deal({ emailId: i + 1, week, localDate: week, value: 20 + i * 10 })),
        deal({ emailId: 9, week: "2026-02-16", localDate: "2026-02-17", value: 70, upTo: true }),
        deal({ emailId: 9, kind: "free_shipping", value: null }),
        deal({ emailId: 1, kind: "amount_off", value: 25 }),
        deal({ companyId: "other.com", emailId: 99, value: 90 }),
      ],
      topEmails: {
        percent_off: [top({ emailId: 9, value: 70, upTo: true }), top({ emailId: 5, value: 60 })],
        amount_off: [top({ emailId: 1, value: 25, rawText: "$25 off" })],
      },
    });
    const profile = (await makeUseCases(repo, march).getStoreProfile({ companyId: "gap.com" }))!;

    expect(profile).toMatchObject({
      id: "gap.com",
      name: "Gap",
      weeksSoFar: 10,
      weeksWithDeal: 5,
      lastDeal: "2026-02-17",
      longestGap: 2,
      bestFlat: { value: 60, weeks: 1, lastWeek: "2026-02-16" },
      bestUpTo: { value: 70, weeks: 1, lastWeek: "2026-02-16" },
      enough: true,
      typical: 40,
      quietest: { value: 20, upTo: false, week: "2026-01-05" },
      freeShippingEmails: 1,
      bogoEmails: 0,
    });
    expect(profile.weeks).toHaveLength(10);
    expect(profile.points["2026-02-16"]).toEqual({ value: 70, upTo: true });
    expect(profile.months.map((m) => [m.month, m.best?.value ?? null, m.emails])).toEqual([
      ["2026-01", 40, 3],
      ["2026-02", 70, 3],
      ["2026-03", null, 0],
    ]);
    expect(profile.topEmails.map((e) => [e.id, e.week, e.deals[0].value])).toEqual([
      [9, "2026-01-05", 70],
      [5, "2026-01-05", 60],
    ]);
    expect(profile.dollarOff).toMatchObject({ emails: 1, typical: null });
    expect(profile.dollarOff.top.map((e) => e.deals[0].rawText)).toEqual(["$25 off"]);
    expect(repo.calls.find((c) => c.method === "storeDeals")?.args).toEqual(["2026-01-01", "gap.com"]);
    expect(repo.calls.filter((c) => c.method === "topEmails").map((c) => c.args[0])).toEqual([
      { companyId: "gap.com", since: "2026-01-01", kind: "percent_off", limit: 5 },
      { companyId: "gap.com", since: "2026-01-01", kind: "amount_off", limit: 3 },
    ]);
  });

  it("skips the dollar-off query when there are none", async () => {
    const repo = new FakeRepository({ companies, storeDeals: [deal({})] });
    const profile = (await makeUseCases(repo, march).getStoreProfile({ companyId: "gap.com" }))!;
    expect(profile.enough).toBe(false);
    expect(profile.typical).toBeNull();
    expect(profile.dollarOff).toEqual({ emails: 0, typical: null, top: [] });
    const topCalls = repo.calls.filter((c) => c.method === "topEmails").map((c) => c.args[0] as TopEmailsQuery);
    expect(topCalls.map((q) => q.kind)).toEqual(["percent_off"]);
  });
});

describe("getStoreTable", () => {
  const march = { now: () => new Date("2026-03-04T17:00:00Z") };
  const row = (over: Partial<StoreDealRow>): StoreDealRow => ({
    companyId: "gap.com",
    emailId: 1,
    kind: "percent_off",
    week: "2026-01-05",
    localDate: "2026-01-06",
    value: 30,
    upTo: false,
    ...over,
  });

  it("lists stores from last year too, with nothing yet this year", async () => {
    const repo = new FakeRepository({ companies: [{ id: "gap.com", name: "Gap", emails: 9 }] });
    const table = await makeUseCases(repo, { now: () => new Date("2027-01-02T17:00:00Z") }).getStoreTable();
    expect(table).toEqual([
      expect.objectContaining({ id: "gap.com", emails: 9, weeksSoFar: 1, weeksWithDeal: 0, typical: null, lastDeal: null }),
    ]);
    expect(repo.calls.map((c) => [c.method, c.args[0]])).toEqual([
      ["storeDeals", "2027-01-01"],
      ["companies", "2026-01-01"],
    ]);
  });

  it("sums up every store with one query for all their deals, in the companies' order", async () => {
    const weeks = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"];
    const repo = new FakeRepository({
      companies: [
        { id: "gap.com", name: "Gap", emails: 9 },
        { id: "tiny.com", name: "Tiny", emails: 1 },
      ],
      storeDeals: [
        ...weeks.map((week, i) => row({ week, localDate: week, value: 10 * (i + 1), emailId: i })),
        row({ value: 70, upTo: true }),
        row({ companyId: "tiny.com", value: 15, week: "2026-02-16", localDate: "2026-02-18" }),
      ],
    });
    const table = await makeUseCases(repo, march).getStoreTable();
    expect(table).toEqual([
      {
        id: "gap.com",
        name: "Gap",
        emails: 9,
        weeksSoFar: 10,
        weeksWithDeal: 5,
        typical: 40, // the weekly bests are 70 ("up to"), 20, 30, 40 and 50
        bestFlat: 50,
        bestUpTo: 70,
        lastDeal: "2026-02-02",
      },
      {
        id: "tiny.com",
        name: "Tiny",
        emails: 1,
        weeksSoFar: 10,
        weeksWithDeal: 1,
        typical: null,
        bestFlat: 15,
        bestUpTo: null,
        lastDeal: "2026-02-18",
      },
    ]);
    expect(repo.calls.filter((c) => c.method === "storeDeals").map((c) => c.args)).toEqual([["2026-01-01", undefined]]);
  });
});

describe("getStandouts", () => {
  const weeks = ["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26", "2026-02-02"];
  const deal = (companyId: string, value: number, i: number): StoreDealRow => ({
    companyId,
    emailId: i,
    kind: "percent_off",
    week: weeks[i],
    localDate: weeks[i],
    value,
    upTo: false,
  });
  const recent = (companyId: string, value: number): TopEmailRow => ({
    companyId,
    emailId: 100 + value,
    receivedAt: "2026-02-03T15:00:00Z",
    day: "2026-02-03",
    subject: "Sale",
    week: "2026-02-02",
    value,
    upTo: false,
    rawText: `${value}% off`,
    context: null,
    inSubject: true,
    scope: null,
    items: null,
    categories: [],
    conditions: [],
  });

  it("looks back 7 days from today and agrees with the all-stores table on typical", async () => {
    const repo = new FakeRepository({
      companies: [
        { id: "gap.com", name: "Gap", emails: 9 },
        { id: "jcrew.com", name: "J.Crew", emails: 8 },
      ],
      storeDeals: [...weeks.map((_, i) => deal("gap.com", 30, i)), ...weeks.map((_, i) => deal("jcrew.com", 50, i))],
      recentDeals: [recent("gap.com", 60), recent("jcrew.com", 50)],
    });
    // 17:00 UTC on Feb 4 is Feb 4 in New York.
    const useCases = makeUseCases(repo, { now: () => new Date("2026-02-04T17:00:00Z") });
    const result = await useCases.getStandouts();
    expect(result).toMatchObject({ from: "2026-01-29", to: "2026-02-04" });
    expect(result.offers.map((o) => [o.id, o.name, o.value, o.typical])).toEqual([
      ["gap.com", "Gap", 60, 30],
      ["jcrew.com", "J.Crew", 50, 50],
    ]);
    const table = await useCases.getStoreTable();
    expect(table.map((r) => r.typical)).toEqual(result.offers.map((o) => o.typical));
    expect(repo.calls.find((c) => c.method === "recentDeals")?.args).toEqual(["2026-01-29"]);
  });

  it("doesn't reach back into last year", async () => {
    const repo = new FakeRepository();
    const result = await makeUseCases(repo, { now: () => new Date("2026-01-03T17:00:00Z") }).getStandouts();
    expect(result).toEqual({ from: "2026-01-01", to: "2026-01-03", offers: [] });
  });
});

describe("the site's time zone", () => {
  // Every read is a round trip to the database, so one request reads it once.
  const companies = [{ id: "gap.com", name: "Gap", emails: 9 }];
  const picked = { companyIds: ["gap.com"] };
  type Cases = ReturnType<typeof makeUseCases>;

  it.each<[string, (u: Cases) => Promise<unknown>]>([
    ["getCompanies", (u) => u.getCompanies()],
    ["getHistory", (u) => u.getHistory(picked)],
    ["getDetails", (u) => u.getDetails({ ...picked, week: "2026-01-05" })],
    ["getStoreProfile", (u) => u.getStoreProfile({ companyId: "gap.com" })],
    ["getStoreTable", (u) => u.getStoreTable()],
    ["getStandouts", (u) => u.getStandouts()],
  ])("is read once by %s", async (_, ask) => {
    const repo = new FakeRepository({ companies });
    await ask(makeUseCases(repo, clock));
    expect(repo.timeZoneReads).toBe(1);
  });

  it("is read again by the next request, since a publish may change it", async () => {
    const repo = new FakeRepository({ companies });
    const useCases = makeUseCases(repo, clock);
    await useCases.getCompanies();
    await useCases.getCompanies();
    expect(repo.timeZoneReads).toBe(2);
  });
});

describe("a failing database", () => {
  it("rejects the request instead of answering with less", async () => {
    const repo = new FakeRepository({ companies: [{ id: "gap.com", name: "Gap", emails: 9 }] });
    repo.storeDeals = async () => {
      throw new Error("connection lost");
    };
    const useCases = makeUseCases(repo, clock);
    await expect(useCases.getStoreTable()).rejects.toThrow("connection lost");
    await expect(useCases.getStoreProfile({ companyId: "gap.com" })).rejects.toThrow("connection lost");
  });
});
