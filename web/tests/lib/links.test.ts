// Pages must build their links with lib/routes.ts, discountsHref or storeHref. A path
// written by hand is how old addresses (/past-discounts/..., until the site moved to the
// root) slip back in.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(__dirname, "..", "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    if (statSync(path.join(root, rel)).isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(name) ? [rel] : [];
  });
}

// A string or template literal that starts with a page's address: "/stores…", "/about",
// "/privacy", "/?…", or "/" alone; or with an old one that only redirects.
const PAGE_PATH = /["'`](\/stores\b|\/about\b|\/privacy\b|\/\?|\/["'`]|\/dividend-calculator\b|\/past-discounts\b)/;

// Next's typed route props name a route, not a link: LayoutProps<"/">.
const ROUTE_TYPE = /\b(?:Layout|Page)Props<["'][^"']*["']>/g;
const isComment = (line: string) => /^\s*(\/\/|\/\*|\*)/.test(line);

function handWritten(dirs: string[]): string[] {
  return dirs
    .flatMap(sourceFiles)
    .map((file) => file.replaceAll("\\", "/"))
    // API routes aren't pages; routes.ts is where the paths are written, once.
    .filter((file) => !file.startsWith("app/api/") && file !== "lib/routes.ts")
    .flatMap((file) =>
      readFileSync(path.join(root, file), "utf8")
        .split("\n")
        .map((line, i) => ({ line, i }))
        .filter(({ line }) => !isComment(line) && PAGE_PATH.test(line.replace(ROUTE_TYPE, "")))
        .map(({ line, i }) => `${file}:${i + 1}: ${line.trim()}`),
    );
}

describe("links", () => {
  it("recognizes a page address", () => {
    expect(PAGE_PATH.test('<Link href="/stores">')).toBe(true);
    expect(PAGE_PATH.test("`/stores/${id}`")).toBe(true);
    expect(PAGE_PATH.test('href="/"')).toBe(true);
    expect(PAGE_PATH.test('"/?stores=gap.com"')).toBe(true);
    expect(PAGE_PATH.test('"/api/stores"')).toBe(false);
    expect(PAGE_PATH.test('"/past-discounts/stores"')).toBe(true);
    expect(PAGE_PATH.test('<Link href="/dividend-calculator/sign-in">')).toBe(true);
    expect(PAGE_PATH.test('"/api/dividend-calculator/portfolio"')).toBe(false);
    expect(PAGE_PATH.test('LayoutProps<"/dividend-calculator">'.replace(ROUTE_TYPE, ""))).toBe(false);
    expect(PAGE_PATH.test('LayoutProps<"/">'.replace(ROUTE_TYPE, ""))).toBe(false);
    expect(isComment('/** just "/" when nothing is picked */')).toBe(true);
  });

  it("finds no hand-written address in the pages or lib/", () => {
    expect(handWritten(["app", "lib"])).toEqual([]);
  });
});
