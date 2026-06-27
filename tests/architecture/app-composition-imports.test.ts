import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const appRoot = join(workspaceRoot, "src", "app");
const modulesRoot = join(workspaceRoot, "src", "modules");

describe("app composition imports", () => {
  it("uses explicit slice layers instead of broad module root barrels", () => {
    const moduleNames = new Set(
      readdirSync(modulesRoot).filter((entry) => statSync(join(modulesRoot, entry)).isDirectory())
    );
    const broadModuleImport = /(?:from\s+|import\s*)["']@modules\/([^/"']+)["']/g;
    const violations = listFiles(appRoot)
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return [...source.matchAll(broadModuleImport)]
          .filter((match) => moduleNames.has(match[1]))
          .map((match) => `${relative(workspaceRoot, path)} imports ${match[0]}`);
      });

    expect(violations).toEqual([]);
  });
});

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
