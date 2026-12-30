import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { initial, logoSrc } from "@/lib/logos";
import list from "@/lib/logos.json";

const folder = path.join(__dirname, "..", "..", "public", "logos");

describe("store logos", () => {
  // A listed logo without its file would be a broken image; a file that isn't listed is never shown.
  it("lists exactly the files there are", () => {
    expect(readdirSync(folder).sort()).toEqual(list.map((id) => `${id}.webp`).sort());
  });

  it("keeps every file small", () => {
    const large = readdirSync(folder).filter((file) => statSync(path.join(folder, file)).size > 12_000);
    expect(large).toEqual([]);
  });

  it("gives a store its logo, or null for its first letter", () => {
    expect(logoSrc("gap.com")).toBe("/logos/gap.com.webp");
    expect(logoSrc("not-a-store.com")).toBeNull();
  });

  it("takes the first letter or digit of a name", () => {
    expect(initial("Brooklinen")).toBe("B");
    expect(initial("  éclair")).toBe("É");
    expect(initial("#1 Cochran")).toBe("1");
    expect(initial("…")).toBe("?");
  });
});
