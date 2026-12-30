import type { NextRequest } from "next/server";
import { services } from "@/composition";
import { HistoryQuery, paramsOf } from "../_lib/params";
import { respond } from "../_lib/respond";

// GET /api/history?companies=gap.com,macys.com&year=2026 (year is optional)
export async function GET(request: NextRequest) {
  return respond(async () => {
    const q = HistoryQuery.parse(paramsOf(request.nextUrl.searchParams));
    return services().getHistory({ companyIds: q.companies, year: q.year });
  });
}
