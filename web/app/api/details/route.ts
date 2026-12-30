import type { NextRequest } from "next/server";
import { services } from "@/composition";
import { DetailsQuery, paramsOf } from "../_lib/params";
import { respond } from "../_lib/respond";

// GET /api/details?companies=gap.com,macys.com&week=2026-06-29
//     /api/details?companies=gap.com&month=2026-06 (a month instead of a week)
//     /api/details?companies=gap.com&week=2026-06-29&month=2026-07 (only the week's days in July)
export async function GET(request: NextRequest) {
  return respond(async () => {
    const { companies, ...period } = DetailsQuery.parse(paramsOf(request.nextUrl.searchParams));
    return services().getDetails({ companyIds: companies, ...period });
  });
}
