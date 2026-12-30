export type Config = {
  /**
   * The public database written by `tracker publish`, such as postgresql:///discounts_public.
   * Never the private one.
   */
  publicDatabaseUrl: string;
};

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const publicDatabaseUrl = env.PUBLIC_DATABASE_URL;
  if (!publicDatabaseUrl) {
    throw new Error("PUBLIC_DATABASE_URL isn't set: the address of the public database, in web/.env.local on the PC.");
  }
  return { publicDatabaseUrl };
}
