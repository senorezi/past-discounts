// What the website's Postgres connections allow, and how they survive a restart of the server.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { postgresDatabase } from "../support/databases";

let db: Awaited<ReturnType<typeof postgresDatabase>>;
beforeAll(async () => {
  db = await postgresDatabase("INSERT INTO meta VALUES ('timezone', 'America/New_York')");
}, 30_000);
afterAll(() => db.drop());
afterEach(() => vi.restoreAllMocks());

describe("openPool", () => {
  it("gives up on a query after 5 seconds", async () => {
    expect((await db.pool.query("SHOW statement_timeout")).rows).toEqual([{ statement_timeout: "5s" }]);
  });

  it("carries on after its connections are cut", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await db.repo.timeZone();
    const lost = new Promise((resolve) => db.pool.once("error", resolve));
    const cutter = await db.pool.connect(); // the one idle connection; the next is opened to cut it
    const { rows } = await cutter.query("SELECT pg_backend_pid() AS pid");
    const other = await db.pool.connect();
    cutter.release();
    await other.query("SELECT pg_terminate_backend($1)", [rows[0].pid]);
    other.release();
    await lost;
    expect(log).toHaveBeenCalledOnce();
    expect(await db.repo.timeZone()).toBe("America/New_York");
  });
});
