import type { NextRequest } from "next/server";
import { services } from "@/composition";
import { paramsOf, StoreQuery } from "../_lib/params";
import { NotFoundError, respond } from "../_lib/respond";

// GET /api/store?company=gap.com: one store's year, summed up
export async function GET(request: NextRequest) {
  return respond(async () => {
    const q = StoreQuery.parse(paramsOf(request.nextUrl.searchParams));
    const profile = await services().getStoreProfile({ companyId: q.company });
    if (!profile) throw new NotFoundError("We have no percentage discounts from that store this year or last.");
    return profile;
  });
}
