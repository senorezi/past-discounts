// The dependency rule: imports point inward.
//   core/domain       -> nothing outside core/domain
//   core/application  -> core/domain and core/application only
//   infrastructure    -> core, never app/ or composition
//   app (client code) -> never infrastructure or composition; only API routes use composition
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(root, dir)).flatMap((name) => {
    const rel = path.join(dir, name);
    if (statSync(path.join(root, rel)).isDirectory()) return sourceFiles(rel);
    return /\.(ts|tsx)$/.test(name) ? [rel] : [];
  });
}

/** Every module a file imports, resolved to a path from the web root ("next", "zod" etc. stay bare). */
function importsOf(file: string): string[] {
  const source = readFileSync(path.join(root, file), "utf8");
  const specs = [...source.matchAll(/(?:^|\n)\s*(?:import|export)\s[^"']*?from\s+["']([^"']+)["']|import\s+["']([^"']+)["']/g)];
  return specs.map((m) => {
    const spec = m[1] ?? m[2];
    if (spec.startsWith("@/")) return spec.slice(2);
    if (spec.startsWith(".")) return path.posix.normalize(path.join(path.dirname(file), spec).replaceAll("\\", "/"));
    return spec;
  });
}

function violations(dir: string, allowed: (target: string) => boolean): string[] {
  return sourceFiles(dir).flatMap((file) =>
    importsOf(file)
      .filter((target) => !allowed(target))
      .map((target) => `${file.replaceAll("\\", "/")} imports ${target}`),
  );
}

describe("architecture", () => {
  it("finds the files it checks", () => {
    expect(sourceFiles("core").length).toBeGreaterThan(3);
    expect(importsOf("core/application/useCases.ts")).toContain("core/domain/rules");
  });

  it("keeps the domain free of everything else", () => {
    expect(violations("core/domain", (t) => t.startsWith("core/domain/"))).toEqual([]);
  });

  it("lets the application layer use only the domain and itself", () => {
    expect(violations("core/application", (t) => t.startsWith("core/domain/") || t.startsWith("core/application/"))).toEqual([]);
  });

  it("keeps infrastructure from depending on the app or the composition root", () => {
    expect(violations("infrastructure", (t) => !t.startsWith("app/") && t !== "composition")).toEqual([]);
  });

  it("wires adapters only in the composition root, and uses it only from API routes", () => {
    const outsideApi = sourceFiles("app").filter((f) => !f.replaceAll("\\", "/").startsWith("app/api/"));
    const bad = outsideApi.flatMap((file) =>
      importsOf(file)
        .filter((t) => t === "composition" || t.startsWith("infrastructure/"))
        .map((t) => `${file} imports ${t}`),
    );
    expect(bad).toEqual([]);
    expect(violations("app/api", (t) => !t.startsWith("infrastructure/"))).toEqual([]);
  });
});
