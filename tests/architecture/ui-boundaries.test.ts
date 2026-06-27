import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const modulesRoot = join(workspaceRoot, "src", "modules");

describe("UI boundaries", () => {
  it("keeps slice UI independent from Domain and Application internals", () => {
    const violations = listFiles(modulesRoot)
      .filter((path) => path.includes(`${separator()}UI${separator()}`))
      .filter((path) => /\.(ts|tsx)$/.test(path))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8");
        return [
          ...source.matchAll(
            /(?:import|export)\s+(?:type\s+)?(?:[^'"]+\s+from\s+)?["'](?:\.\.\/|@modules\/[^"']+\/)(?:Domain|Application)\//g
          )
        ]
          .map((match) => `${path.replace(`${workspaceRoot}${separator()}`, "")}: ${match[0]}`);
      });

    expect(violations).toEqual([]);
  });
});

const separator = () => (process.platform === "win32" ? "\\" : "/");

const listFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
