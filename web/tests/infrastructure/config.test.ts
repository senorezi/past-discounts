import { describe, expect, it } from "vitest";
import { loadConfig } from "@/infrastructure/config";

const url = "postgresql:///discounts_public";

describe("loadConfig", () => {
  it("reads PUBLIC_DATABASE_URL, and nothing else: this site holds no secrets", () => {
    const c = loadConfig({ PUBLIC_DATABASE_URL: url, MASSIVE_API_KEY: "key", SESSION_SECRET: "secret" });
    expect(c).toEqual({ publicDatabaseUrl: url });
  });

  it.each([{}, { PUBLIC_DATABASE_URL: "" }])("says what to set when the address is missing (%j)", (env) => {
    expect(() => loadConfig(env)).toThrow(/PUBLIC_DATABASE_URL isn't set.*web\/\.env\.local/);
  });
});
