import { connection } from "next/server";
import { services } from "@/composition";
import { respond } from "../_lib/respond";

// GET /api/standouts: the biggest percentage discounts of the last 7 days, one per store
export async function GET() {
  await connection(); // read the database on every request, never at build time
  return respond(() => services().getStandouts());
}
