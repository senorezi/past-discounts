import { describe, expect, it } from "vitest";
import { DetailsQuery, HistoryQuery, paramsOf, StoreQuery } from "@/app/api/_lib/params";

const parse = (qs: string) => HistoryQuery.safeParse(paramsOf(new URLSearchParams(qs)));

describe("HistoryQuery", () => {
  it("normalizes companies", () => {
    expect(parse("companies=Gap.com,%20jcrew.com,,").data).toEqual({
      companies: ["gap.com", "jcrew.com"],
    });
  });

  it("ignores the filters old links may still carry", () => {
    // The page had a category menu and an "up to" checkbox until 2026-12-28.
    expect(parse("companies=gap.com&upTo=0&category=apparel'--").data).toEqual({ companies: ["gap.com"] });
  });

  it.each([
    ["too many companies", "companies=a.com,b.com,c.com,d.com,e.com,f.com"],
    ["a company that isn't a domain", "companies=gap.com;drop%20table"],
  ])("rejects %s", (_, qs) => expect(parse(qs).success).toBe(false));

  it("uses the first value of a repeated parameter", () => {
    expect(parse("year=2025&year=2026").data?.year).toBe("2025");
  });
});

describe("HistoryQuery year", () => {
  it("is optional, and four digits", () => {
    expect(parse("year=2026").data?.year).toBe("2026");
    expect(parse("").data?.year).toBeUndefined();
    expect(parse("year=26").success).toBe(false);
  });
});

describe("DetailsQuery", () => {
  const parseDetails = (qs: string) => DetailsQuery.safeParse(paramsOf(new URLSearchParams(qs)));

  it("needs a real date for the week", () => {
    expect(parseDetails("companies=gap.com&week=2026-12-07").data).toMatchObject({ week: "2026-12-07" });
    for (const qs of ["companies=gap.com", "week=2026-02-30", "week=yesterday", "week=0000-01-03"]) {
      expect(parseDetails(qs).success).toBe(false);
    }
  });

  it("takes a month instead of a week, or a week cut to a month", () => {
    const month = parseDetails("companies=gap.com&month=2026-11").data;
    expect(month).toMatchObject({ month: "2026-11" });
    expect(month).not.toHaveProperty("week");
    expect(parseDetails("month=2026-11&week=2026-11-30").data).toMatchObject({ month: "2026-11", week: "2026-11-30" });
    for (const qs of ["month=2026-13", "month=2026-1", "month=0000-01", "month=0009-01"]) {
      expect(parseDetails(qs).success).toBe(false);
    }
  });
});

describe("StoreQuery", () => {
  const parseStore = (qs: string) => StoreQuery.safeParse(paramsOf(new URLSearchParams(qs)));

  it("reads one store, lowercased, and nothing else", () => {
    expect(parseStore("company=%20Gap.com").data).toEqual({ company: "gap.com" });
    expect(parseStore("company=gap.com&upTo=0").data).toEqual({ company: "gap.com" });
  });

  it.each([
    ["no store", ""],
    ["two stores", "company=gap.com,jcrew.com"],
    ["a store that isn't a domain", "company=gap.com;drop%20table"],
  ])("rejects %s", (_, qs) => expect(parseStore(qs).success).toBe(false));
});
