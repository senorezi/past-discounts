import { notFound } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CACHE_CONTROL, NotFoundError, respond } from "@/app/api/_lib/respond";

afterEach(() => vi.restoreAllMocks());

describe("respond", () => {
  it("returns the result as cacheable JSON", async () => {
    const res = await respond(async () => ({ ok: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(CACHE_CONTROL);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("turns bad input into a 400 with the message", async () => {
    const res = await respond(async () => z.object({ week: z.string("week is required") }).parse({}));
    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBeNull();
    expect(await res.json()).toEqual({ error: "week is required" });
  });

  it("turns NotFoundError into a 404 with its message", async () => {
    const res = await respond(async () => {
      throw new NotFoundError("No such store.");
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "No such store." });
  });

  it("hides other errors behind a generic 500", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await respond(async () => {
      throw new Error('password authentication failed for user "secret"');
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(JSON.stringify(body)).not.toContain("secret");
    expect(log).toHaveBeenCalledOnce();
  });

  it("hands Next.js's own signals back to Next.js, unlogged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(respond(async () => notFound())).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK"),
    });
    expect(log).not.toHaveBeenCalled();
  });
});
