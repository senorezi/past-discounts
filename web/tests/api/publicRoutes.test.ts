// Past Discounts' API is public and read-only. The old Dividend Calculator's sign-in and
// holdings routes were removed on 2026-12-26; this keeps private routes from coming back
// unnoticed, since every response here may be cached and shared (respond()).
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const api = path.join(__dirname, "..", "..", "app", "api");
const routes = readdirSync(api).filter((name) => !name.startsWith("_"));

describe("API routes", () => {
  it("are Past Discounts' six, with no sign-in and no holdings", () => {
    expect(routes.sort()).toEqual(["companies", "details", "history", "standouts", "store", "stores"]);
  });

  it("only read: none exports a method that changes something", () => {
    for (const name of routes) {
      const source = readFileSync(path.join(api, name, "route.ts"), "utf8");
      expect(source).not.toMatch(/export (async )?function (POST|PUT|PATCH|DELETE)\b/);
    }
  });
});
