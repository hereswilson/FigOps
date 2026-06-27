import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const coreRoot = join(workspaceRoot, "src", "core");

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

describe("core boundary map", () => {
  it("documents every shared core package so shared kernel growth stays intentional", () => {
    const path = "docs/core-boundary-map.md";

    expect(existsSync(join(workspaceRoot, ...path.split("/")))).toBe(true);

    const boundaryMap = readWorkspaceFile(path);
    const corePackages = readdirSync(coreRoot)
      .filter((entry) => statSync(join(coreRoot, entry)).isDirectory())
      .sort();

    corePackages.forEach((corePackage) => {
      expect(boundaryMap).toContain(`src/core/${corePackage}`);
    });
  });

  it("keeps core packages independent from feature modules", () => {
    const coreFiles = listFiles(coreRoot).filter((path) => /\.(ts|tsx)$/.test(path));
    const moduleImports = coreFiles.flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return [...source.matchAll(/(?:import|export)\s+(?:[^'"]+\s+from\s+)?["'](@modules\/[^"']+)["']/g)]
        .map((match) => `${relative(workspaceRoot, file)} imports ${match[1]}`);
    });

    expect(moduleImports).toEqual([]);
  });
});

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
