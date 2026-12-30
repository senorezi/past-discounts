import { describe, expect, it } from "vitest";
import { ABOUT, DISCOUNTS, DIVIDEND_CALCULATOR, DIVIDEND_TRACKER, OLD_BASE, PORTFOLIO_URL, PRIVACY, STORES } from "@/lib/routes";

describe("routes", () => {
  it("puts Past Discounts at the root of its own address, Discounts first", () => {
    expect([DISCOUNTS, STORES, ABOUT, PRIVACY]).toEqual(["/", "/stores", "/about", "/privacy"]);
  });

  it("links back to the portfolio over https", () => {
    expect(PORTFOLIO_URL).toBe("https://carlcastillo.dev");
  });

  it("keeps the addresses it left behind, for the redirects", () => {
    expect(OLD_BASE).toBe("/past-discounts");
    expect(DIVIDEND_CALCULATOR).toBe("/dividend-calculator");
    expect(DIVIDEND_TRACKER).toBe("https://dividends.carlcastillo.dev");
  });
});
