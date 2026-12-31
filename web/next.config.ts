import type { NextConfig } from "next";
import { DIVIDEND_CALCULATOR, DIVIDEND_TRACKER, OLD_BASE } from "./lib/routes";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Only the Dockerfile sets this: a self-contained .next/standalone for the image. The server
  // runs `next start`, which doesn't support it, so deploy.sh and the PC build without it.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  // Next marks public files "don't cache". A day lets Cloudflare and browsers keep the logos,
  // and a replaced one still shows up by the next day.
  headers() {
    return [{ source: "/logos/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] }];
  },
  // Links shared while the site was under /past-discounts keep working, query string
  // included (/past-discounts?stores=gap.com -> /?stores=gap.com). Temporary (307) at
  // first, permanent once the new address has settled. The old Dividend Calculator's
  // addresses go to Dividend Tracker for good (308). pastdiscounts.com itself is
  // redirected by Caddy: deploy/caddy/past-discounts.caddy.
  redirects() {
    return [
      // Two rules: with one "/:path*", the bare prefix would get an empty Location and loop.
      { source: OLD_BASE, destination: "/", permanent: false },
      { source: `${OLD_BASE}/:path+`, destination: "/:path+", permanent: false },
      { source: `${DIVIDEND_CALCULATOR}/:path*`, destination: `${DIVIDEND_TRACKER}/:path*`, permanent: true },
    ];
  },
};

export default nextConfig;
