// Past Discounts lived under /past-discounts from 2026-12-16 until it got its own address,
// https://pastdiscounts.carlcastillo.dev. Links shared in that time still work, query
// string included: /past-discounts/stores/gap.com?upTo=0 -> /stores/gap.com?upTo=0.
import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

const redirects = async () => nextConfig.redirects!();

describe("redirects", () => {
  it("sends /past-discounts and every page under it to the root, temporary at first", async () => {
    const r = await redirects();
    expect(r).toContainEqual({ source: "/past-discounts", destination: "/", permanent: false });
    expect(r).toContainEqual({ source: "/past-discounts/:path+", destination: "/:path+", permanent: false });
  });

  // "/:path*" with nothing after the prefix becomes an empty Location, which a browser
  // reads as "this page again": /past-discounts looped on 2026-12-26.
  it("never sends a bare prefix to an empty address", async () => {
    for (const { destination } of await redirects()) expect(destination).not.toBe("/:path*");
  });

  it("sends the old Dividend Calculator's pages to Dividend Tracker for good", async () => {
    expect(await redirects()).toContainEqual({
      source: "/dividend-calculator/:path*",
      destination: "https://dividends.carlcastillo.dev/:path*",
      permanent: true,
    });
  });

  it("redirects nothing else: not the pages at the root, and never the API", async () => {
    const sources = (await redirects()).map((r) => r.source);
    expect(sources.sort()).toEqual(["/dividend-calculator/:path*", "/past-discounts", "/past-discounts/:path+"]);
  });
});
