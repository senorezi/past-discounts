import { connection } from "next/server";
import { services } from "@/composition";
import { respond } from "../_lib/respond";

// GET /api/stores: every store with a percentage discount this year or last, one row each
export async function GET() {
  await connection(); // read the database on every request, never at build time
  return respond(() => services().getStoreTable());
}
