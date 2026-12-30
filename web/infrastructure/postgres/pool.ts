import pg from "pg";

/**
 * A small pool of connections to the public database:
 * - every transaction is read-only, whatever the role is allowed to do;
 * - a query over 5 seconds is cancelled, and so is waiting that long for a connection.
 */
export function openPool(databaseUrl: string): pg.Pool {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    application_name: "past-discounts-web",
    max: 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    options: "-c default_transaction_read_only=on -c statement_timeout=5000",
  });
  // An idle connection breaks when Postgres restarts. Without a listener that would stop
  // the whole website; with one, the pool drops the connection and opens another.
  pool.on("error", (err) => console.error("An idle database connection was lost:", err.message));
  return pool;
}
