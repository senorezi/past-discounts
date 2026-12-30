import { describe, expect, it } from "vitest";
import { storeHistory, type OfferRow } from "@/core/domain/history";

const offer = (localDate: string, value: number | null, over: Partial<OfferRow> = {}): OfferRow => ({
  companyId: "gap.com",
  localDate,
  kind: value === null ? "free_shipping" : "percent_off",
  value,
  upTo: false,
  ...over,
});

describe("storeHistory", () => {
  it("keeps the best per month and per week, an exact discount beating an equal 'up to'", () => {
    const { months, weeks } = storeHistory([
      offer("2026-03-03", 40),
      offer("2026-03-04", 60, { upTo: true }),
      offer("2026-03-10", 60),
      offer("2026-03-11", 20),
    ]);
    expect(months).toEqual({ "2026-03": { value: 60, upTo: false } });
    expect(weeks).toEqual({ "2026-03-02": { value: 60, upTo: true }, "2026-03-09": { value: 60, upTo: false } });
  });

  it("splits a week between its two months, so a month's best is always one of its weeks'", () => {
    // The week of Mar 30: 50% on Mar 31, 70% on Apr 2.
    const { months, weeks } = storeHistory([offer("2026-03-31", 50), offer("2026-04-02", 70)]);
    expect(months).toEqual({ "2026-03": { value: 50, upTo: false }, "2026-04": { value: 70, upTo: false } });
    expect(weeks).toEqual({ "2026-03-30": { value: 50, upTo: false }, "2026-04-01": { value: 70, upTo: false } });
  });

  it("tells 'offers, but no percentage' (null) from 'nothing on record' (no key)", () => {
    const { months } = storeHistory([offer("2026-01-06", null), offer("2026-02-03", 25, { kind: "amount_off" })]);
    expect(months).toEqual({ "2026-01": null, "2026-02": null });
    expect("2026-03" in months).toBe(false);
  });

  it("keeps the percentage when the same month also has other offers, whatever the order", () => {
    const rows = [offer("2026-01-06", null), offer("2026-01-07", 30)];
    expect(storeHistory(rows).months["2026-01"]).toEqual({ value: 30, upTo: false });
    expect(storeHistory([...rows].reverse()).months["2026-01"]).toEqual({ value: 30, upTo: false });
  });

  it("keeps a real 0% as a value", () => {
    expect(storeHistory([offer("2026-01-06", 0)]).months["2026-01"]).toEqual({ value: 0, upTo: false });
  });
});
