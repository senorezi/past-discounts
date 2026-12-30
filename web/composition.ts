// Composition root: the one place that knows which adapter implements which port.
// Server only: it opens the database, which must never reach the browser bundle.
import "server-only";

import { makeUseCases, type UseCases } from "./core/application/useCases";
import { loadConfig } from "./infrastructure/config";
import { PgDiscountReadRepository } from "./infrastructure/postgres/PgDiscountReadRepository";
import { openPool } from "./infrastructure/postgres/pool";

let instance: UseCases | null = null;

/** Past Discounts' use cases, wired to the public database. Built on first use, then shared. */
export function services(): UseCases {
  if (!instance) {
    const repo = new PgDiscountReadRepository(openPool(loadConfig().publicDatabaseUrl));
    instance = makeUseCases(repo, { now: () => new Date() });
  }
  return instance;
}
