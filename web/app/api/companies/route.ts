import { connection } from "next/server";
import { services } from "@/composition";
import { respond } from "../_lib/respond";

// GET /api/companies: companies with percentage discounts this year or last, most emails first
export async function GET() {
  await connection(); // read the database on every request, never at build time
  return respond(() => services().getCompanies());
}
