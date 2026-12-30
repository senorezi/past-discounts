import { describe, expect, it } from "vitest";
import { groupWeek, isBetter, sortCategories, type WeekDealRow } from "@/core/domain/rules";

describe("isBetter", () => {
  it("prefers the higher value, and exact over 'up to' on a tie", () => {
    expect(isBetter({ value: 30, upTo: false }, undefined)).toBe(true);
    expect(isBetter({ value: 40, upTo: true }, { value: 30, upTo: false })).toBe(true);
    expect(isBetter({ value: 30, upTo: false }, { value: 30, upTo: true })).toBe(true);
    expect(isBetter({ value: 30, upTo: true }, { value: 30, upTo: false })).toBe(false);
    expect(isBetter({ value: 30, upTo: false }, { value: 30, upTo: false })).toBe(false);
    expect(isBetter({ value: 20, upTo: false }, { value: 30, upTo: true })).toBe(false);
  });
});

describe("sortCategories", () => {
  it("puts categories named in the email first, then alphabetical", () => {
    const sorted = sortCategories([
      { key: "shoes", fromSender: true },
      { key: "home", fromSender: false },
      { key: "apparel", fromSender: true },
      { key: "beauty", fromSender: false },
    ]);
    expect(sorted.map((c) => c.key)).toEqual(["beauty", "home", "apparel", "shoes"]);
  });
});

describe("groupWeek", () => {
  const row = (over: Partial<WeekDealRow & { extra: string }>): WeekDealRow => ({
    companyId: "gap.com",
    emailId: 1,
    receivedAt: "2026-12-07T15:00:00Z",
    day: "2026-12-07",
    subject: "Sale",
    value: 40,
    upTo: false,
    rawText: "40% off",
    context: null,
    inSubject: true,
    scope: "sitewide",
    items: null,
    categories: [],
    conditions: [],
    ...over,
  });

  it("groups by company in the order asked for, then by email, keeping row order", () => {
    const names = new Map([["gap.com", "Gap"]]);
    const result = groupWeek(
      ["oldnavy.com", "gap.com"],
      names,
      [
        row({ emailId: 2, value: 50, rawText: "50% off" }),
        row({ emailId: 1, value: 40 }),
        row({ emailId: 2, value: 30, rawText: "30% off" }),
        row({ companyId: "unasked.com", emailId: 9 }),
      ],
    );
    expect(result.map((c) => [c.id, c.name])).toEqual([
      ["oldnavy.com", "oldnavy.com"],
      ["gap.com", "Gap"],
    ]);
    expect(result[0].emails).toEqual([]);
    expect(result[1].emails.map((e) => [e.id, e.deals.map((d) => d.value)])).toEqual([
      [2, [50, 30]],
      [1, [40]],
    ]);
  });

  it("copies only the response fields", () => {
    const extra = { ...row({}), extra: "secret" } as WeekDealRow;
    const [company] = groupWeek(["gap.com"], new Map(), [extra]);
    expect(Object.keys(company.emails[0]).sort()).toEqual(["day", "deals", "id", "receivedAt", "subject"]);
    expect(Object.keys(company.emails[0].deals[0]).sort()).toEqual(
      ["categories", "conditions", "context", "inSubject", "items", "rawText", "scope", "upTo", "value"].sort(),
    );
  });
});
