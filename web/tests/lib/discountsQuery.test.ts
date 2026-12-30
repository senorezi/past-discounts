import { describe, expect, it } from "vitest";
import { discountsHref, parseStores } from "@/lib/discountsQuery";

describe("parseStores", () => {
  it("reads nothing from a missing or empty value", () => {
    expect(parseStores(null)).toEqual([]);
    expect(parseStores("")).toEqual([]);
  });

  it("lowercases, trims, drops duplicates and anything that isn't a domain", () => {
    expect(parseStores(" Gap.com, jcrew.com,,gap.com,<script>,a b")).toEqual(["gap.com", "jcrew.com"]);
  });

  it("keeps the order of a link from when several stores could be compared", () => {
    expect(parseStores("macys.com,gap.com")).toEqual(["macys.com", "gap.com"]);
  });
});

describe("discountsHref", () => {
  it("is just / with nothing picked", () => {
    expect(discountsHref()).toBe("/");
  });

  it("names the store", () => {
    expect(discountsHref("gap.com")).toBe("/?stores=gap.com");
  });

  it("round-trips through parseStores", () => {
    const url = new URL(discountsHref("macys.com"), "https://example.com");
    expect(url.pathname).toBe("/");
    expect(parseStores(url.searchParams.get("stores"))).toEqual(["macys.com"]);
  });
});
