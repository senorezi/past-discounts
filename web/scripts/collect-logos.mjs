// Collects each store's own logo into public/logos/ as a 96px square .webp, and lists them in
// lib/logos.json. Run it by hand when stores are added, then look at the new files before committing:
//
//   cd web; node scripts/collect-logos.mjs            only stores without a logo
//   node scripts/collect-logos.mjs --all              every store again
//   node scripts/collect-logos.mjs --only gap.com,... these again
//   node scripts/collect-logos.mjs --out DIR          files, list and a report in DIR instead
//
// Sources, best first: the logo a brand publishes for email apps (BIMI, a DNS record), the icon its
// website declares, and Google's copy of that icon for websites that turn scripts away.
// sharp comes with Next.js.

import { promises as dns } from "node:dns";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const STORES = "https://pastdiscounts.carlcastillo.dev/api/companies";
const SIZE = 96;
/** Smaller than this, a letter looks better than a blurred logo. */
const SMALLEST = 24;
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Stores whose emails come from another domain than their website, or than the brand's own one. */
const WEBSITE = {
  "agjeansoutlet.com": "agjeans.com",
  "allegiant.com": "allegiantair.com",
  "ccsend.com": "ganemjewelers.com",
  "discounttire-email.com": "discounttire.com",
  "emailworldmarket.com": "worldmarket.com",
  "hanzdefuko.com": "www.hanzdefuko.com",
  "mktgdillards.com": "dillards.com",
  "pxsmail.com": "tokyojoes.com",
  "royalcaribbeanmarketing.com": "royalcaribbean.com",
  "shopifyemail.com": "decantified.com",
  "wbxmail.net": "scottsdaleprincess.com",
  "zwilling.com": "staub.com",
};

/** Chosen by eye: the only source to use for a store, or "none" for its first letter. */
const CHOICE = {
  "andrewmiami.com": "none", // its icon is a Vans collaboration, 2026-12
  "singaporeair.com": "google", // its website's icon has bands above and below
  "shopifyemail.com": "none", // DECANTIFIED: couldn't tell which website is its own
};

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const out = option("--out");
const files = out ?? path.join(WEB, "public", "logos");
const list = out ? path.join(out, "logos.json") : path.join(WEB, "lib", "logos.json");
const only = option("--only")?.split(",");

const resolver = new dns.Resolver({ timeout: 3000, tries: 2 });

async function get(url) {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; logo-collector)" },
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? { url: response.url, type: response.headers.get("content-type") ?? "", body: Buffer.from(await response.arrayBuffer()) } : null;
  } catch {
    return null;
  }
}

/** An .ico holds several images; sharp can read the ones stored as PNG. */
function largestInIco(body) {
  if (body.length < 6 || body.readUInt32LE(0) !== 0x10000) return body;
  let best = null;
  for (let i = 0; i < body.readUInt16LE(4) && 22 + 16 * i <= body.length; i++) {
    const length = body.readUInt32LE(14 + 16 * i);
    const start = body.readUInt32LE(18 + 16 * i);
    const image = body.subarray(start, start + length);
    if (image.length > 8 && image.readUInt32BE(0) === 0x89504e47 && (!best || length > best.length)) best = image;
  }
  return best;
}

/** The image if sharp can read it, with its size. A vector is as large as it needs to be. */
async function readable(found) {
  const body = found && largestInIco(found.body);
  if (!body) return null;
  try {
    const { width, height, format } = await sharp(body).metadata();
    return { body, width, height, size: format === "svg" ? 1000 : Math.min(width, height), svg: format === "svg" };
  } catch {
    return null;
  }
}

const sources = {
  async bimi(domain) {
    for (const host of new Set([domain, domain.split(".").slice(-2).join(".")])) {
      try {
        const records = (await resolver.resolveTxt(`default._bimi.${host}`)).map((parts) => parts.join(""));
        const url = records.find((r) => /v=BIMI1/i.test(r))?.match(/\bl=(https:[^;\s]+)/i)?.[1];
        const image = url && (await readable(await get(url)));
        if (image) return image;
      } catch {
        // No record: try the next host.
      }
    }
    return null;
  },

  async site(domain) {
    const home = (await get(`https://www.${domain}/`)) ?? (await get(`https://${domain}/`));
    if (!home) return null;
    const links = (home.body.toString("utf8").match(/<link\b[^>]*>/gi) ?? []).filter((tag) => /\brel=["']?[^"'>]*icon/i.test(tag) && !/mask-icon/i.test(tag));
    const urls = links.flatMap((tag) => {
      const href = tag.match(/\bhref=(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
      const value = href && (href[1] ?? href[2] ?? href[3]).replaceAll("&amp;", "&");
      try {
        return value ? [new URL(value, home.url).href] : [];
      } catch {
        return [];
      }
    });
    urls.push(new URL("/apple-touch-icon.png", home.url).href);
    const images = await Promise.all([...new Set(urls)].filter((u) => u.startsWith("https:")).slice(0, 8).map(async (u) => readable(await get(u))));
    return images.filter(Boolean).sort((a, b) => b.size - a.size)[0] ?? null;
  },

  async google(domain) {
    return readable(await get(`https://www.google.com/s2/favicons?domain=${domain}&sz=128`));
  },
};

/** An opaque square: the logo's own background, or white, or near-black behind a white logo. */
async function square({ body, svg, width }) {
  const input = () => sharp(body, svg ? { density: Math.min(2400, Math.max(72, Math.ceil((72 * 4 * SIZE) / width))) } : {});
  const { data, info } = await input().ensureAlpha().resize(64, 64, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  let seen = 0;
  let light = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    seen++;
    if (Math.min(data[i], data[i + 1], data[i + 2]) > 225) light++;
  }
  const clear = seen < 0.97 * info.width * info.height;
  const background = clear && light > 0.9 * seen ? "#191919" : "#ffffff";
  const flat = await input().flatten({ background }).png().toBuffer();
  const corner = await sharp(flat).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  const around = { r: corner[0], g: corner[1], b: corner[2] };
  // An icon with a color of its own is finished: only empty space is evened out.
  const loose = clear || Math.min(...corner) > 240;
  const trimmed = loose && (await sharp(flat).trim({ threshold: 12 }).png().toBuffer({ resolveWithObject: true }).catch(() => null));
  const cut = trimmed && trimmed.info.width * trimmed.info.height > 0 && (trimmed.info.trimOffsetLeft || trimmed.info.trimOffsetTop);
  const pad = cut ? Math.round(SIZE * 0.08) : 0;
  const image = await sharp(cut ? trimmed.data : flat)
    .resize(SIZE - 2 * pad, SIZE - 2 * pad, { fit: "contain", background: around })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: around })
    .webp({ quality: 88 })
    .toBuffer();
  const shape = cut ? trimmed.info.width / trimmed.info.height : 1;
  return { image, shape: Math.round(shape * 10) / 10 };
}

async function collect({ id, name }) {
  const choice = CHOICE[id];
  if (choice === "none") return { id, name, source: "none" };
  const domain = WEBSITE[id] ?? id;
  let best = null;
  for (const source of choice ? [choice] : ["bimi", "site", "google"]) {
    const found = await sources[source](domain);
    if (found && (!best || found.size > best.size)) best = { ...found, source };
    if (best && best.size >= 64) break;
  }
  if (!best || best.size < SMALLEST) return { id, name, source: "none", size: best?.size };
  try {
    const { image, shape } = await square(best);
    writeFileSync(path.join(files, `${id}.webp`), image);
    return { id, name, source: best.source, size: best.size, shape, bytes: image.length };
  } catch (error) {
    return { id, name, source: "none", error: String(error.message ?? error) };
  }
}

mkdirSync(files, { recursive: true });
const stores = await (await fetch(STORES)).json();
const have = existsSync(list) ? JSON.parse(readFileSync(list, "utf8")) : [];
const queue = stores.filter((s) => (only ? only.includes(s.id) : args.includes("--all") || !have.includes(s.id)));
const report = [];
await Promise.all(
  Array.from({ length: 16 }, async () => {
    while (queue.length) report.push(await collect(queue.shift()));
  }),
);

const got = report.filter((r) => r.source !== "none").map((r) => r.id);
const tried = new Set(report.map((r) => r.id));
writeFileSync(list, `${JSON.stringify([...have.filter((id) => !tried.has(id)), ...got].sort(), null, 2)}\n`);
if (out) writeFileSync(path.join(out, "report.json"), JSON.stringify(report, null, 1));
for (const r of report.sort((a, b) => a.id.localeCompare(b.id))) {
  console.log(`${r.source.padEnd(7)}${String(r.size ?? "").padEnd(6)}${String(r.shape ?? "").padEnd(5)}${r.id}  ${r.name}${r.error ? `  ${r.error}` : ""}`);
}
console.log(`${got.length} of ${report.length} logos, ${Math.round(report.reduce((n, r) => n + (r.bytes ?? 0), 0) / 1024)} KB`);
process.exit(0);
