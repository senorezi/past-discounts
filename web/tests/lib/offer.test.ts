import { describe, expect, it } from "vitest";
import type { DealDetail } from "@/core/domain/types";
import { conditionLabels, offerAmount, offerGuess, offerName, offerPills } from "@/lib/offer";

function deal(over: Partial<DealDetail> = {}): DealDetail {
  return {
    value: 40, upTo: false, rawText: "40% off", context: null, inSubject: false,
    scope: null, items: null, categories: [], conditions: [], ...over,
  };
}

describe("offerAmount", () => {
  it.each([
    [{ value: 40, upTo: false, rawText: "40% off" }, "40%"],
    [{ value: 60, upTo: true, rawText: "Up to 60% off" }, "Up to 60%"],
    [{ value: 70, upTo: true, rawText: "30-70% off" }, "30–70%"],
    [{ value: 65, upTo: true, rawText: "save 25%-65%" }, "25–65%"],
    [{ value: 25, upTo: false, rawText: "an extra 25% off" }, "Extra 25%"],
  ])("%o -> %s", (d, text) => {
    expect(offerAmount(d)).toBe(text);
  });
});

describe("offerName", () => {
  it("uses the email's own words, without shouting", () => {
    expect(offerName(deal({ items: "artificial trees" }))).toBe("Artificial trees");
    expect(offerName(deal({ items: "KITCHEN ORGANIZATION", scope: "category" }))).toBe("Kitchen organization");
    expect(offerName(deal({ items: "Le Creuset" }))).toBe("Le Creuset");
  });

  it("keeps the limit when only some of them are on sale", () => {
    expect(offerName(deal({ items: "cashmere", scope: "select" }))).toBe("Select cashmere");
    expect(offerName(deal({ items: "PRINTERS", scope: "select" }))).toBe("Select printers");
    expect(offerName(deal({ items: "accessories, select sandals", scope: "select" }))).toBe("Accessories, select sandals");
  });

  it("falls back to the scope, then to named categories", () => {
    expect(offerName(deal({ scope: "sitewide" }))).toBe("Sitewide");
    expect(offerName(deal({ scope: "sale" }))).toBe("Sale items");
    expect(offerName(deal({ scope: "select" }))).toBe("Select items");
    expect(offerName(deal({ categories: [{ key: "shoes", fromSender: false }] }))).toBe("Shoes");
  });

  it("never passes off a guess as the email's words", () => {
    const guessed = deal({ categories: [{ key: "apparel", fromSender: true }] });
    expect(offerName(guessed)).toBeNull();
    expect(offerGuess(guessed)).toBe("Probably Apparel");
    expect(offerGuess(deal({ ...guessed, items: "jeans" }))).toBeNull();
    expect(offerGuess(deal())).toBeNull();
  });
});

describe("conditionLabels", () => {
  it("names each one and leaves out keys it doesn't know", () => {
    expect(conditionLabels(["store_card", "bogo", "something_new"])).toEqual(["Store card", "Buy one, get one"]);
  });
});

describe("offerPills", () => {
  it("puts offers that say something first and drops repeats", () => {
    expect(offerPills([
      deal({ value: 65, rawText: "65% off" }),
      deal({ value: 60, upTo: true, rawText: "40-60% off", items: "Shoes" }),
      deal({ value: 60, upTo: true, rawText: "40–60% off", items: "SHOES" }),
      deal({ value: 25, rawText: "25% off", scope: "sitewide", conditions: ["sign_up"] }),
      deal({ value: 20, rawText: "20% off", items: "rugs", conditions: ["code"] }),
    ])).toEqual([
      { amount: "40–60%", detail: "Shoes" },
      { amount: "25%", detail: "Sign-up offer" },
      { amount: "20%", detail: "Rugs · With code" },
      { amount: "65%", detail: null },
    ]);
  });
});
