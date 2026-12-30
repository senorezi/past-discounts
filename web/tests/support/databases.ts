// Small public databases for the repository tests, built from the scraper's migrations:
// a schema change there that the website doesn't follow fails here.
//
// Like the scraper's tests (ingest/tests/conftest.py), this reads TRACKER_TEST_DATABASE_URL
// from the environment or ingest/.env, and fails without it instead of skipping: a green run must mean the queries were really tested.
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import type { DiscountReadRepository } from "@/core/application/ports";
import { PgDiscountReadRepository } from "@/infrastructure/postgres/PgDiscountReadRepository";
import { openPool } from "@/infrastructure/postgres/pool";

const INGEST = path.join(__dirname, "..", "..", "..", "ingest");
const MIGRATIONS = path.join(INGEST, "src", "tracker", "infrastructure", "migrations", "public");
const SETTING = "TRACKER_TEST_DATABASE_URL";

export type TestDatabase = {
  repo: DiscountReadRepository;
  pool: pg.Pool;
  drop: () => Promise<void>;
};

function baseUrl(): string {
  const file = path.join(INGEST, ".env");
  const fromFile = existsSync(file) ? readFileSync(file, "utf8").match(new RegExp(`^${SETTING}=(.+)$`, "m"))?.[1].trim() : "";
  const url = process.env[SETTING] || fromFile;
  if (!url) {
    throw new Error(`${SETTING} isn't set. These tests need Postgres: see "Setting up Postgres on the PC" in docs/discount-tracker.md.`);
  }
  return url;
}

async function onServer(sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: baseUrl() });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

export async function postgresDatabase(seed: string): Promise<TestDatabase> {
  const name = `tracker_test_web_${randomUUID().slice(0, 8)}`;
  await onServer(`CREATE DATABASE ${name} TEMPLATE template0 ENCODING 'UTF8'`);
  const url = new URL(baseUrl());
  url.pathname = `/${name}`;
  const owner = new pg.Client({ connectionString: url.href });
  await owner.connect();
  for (const file of readdirSync(MIGRATIONS).sort()) await owner.query(readFileSync(path.join(MIGRATIONS, file), "utf8"));
  await owner.query(seed);
  await owner.end();
  const pool = openPool(url.href);
  return {
    repo: new PgDiscountReadRepository(pool),
    pool,
    drop: async () => {
      await pool.end();
      await onServer(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    },
  };
}
