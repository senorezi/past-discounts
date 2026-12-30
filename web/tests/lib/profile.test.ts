import { describe, expect, it } from "vitest";
import { OWNER } from "@/lib/profile";

describe("profile", () => {
  it("gives the name in the line at the top, and nothing else about the owner", () => {
    expect(OWNER).toEqual({ name: "Carl Castillo" });
  });
});
