import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(process.cwd(), "src", "modules");
const forbiddenImport = /@modules\/([^/]+)\/(Domain|Application|Infrastructure|UI)\//g;
const cleanArchitectureLayers = [
  "Domain",
  "Application",
  "Infrastructure",
  "PublicAPI",
  "UI"
] as const;

const files = (dir: string): string[] => {
  return readdirSync(dir)
    .flatMap((entry) => {
      const path = join(dir, entry);
      return statSync(path).isDirectory() ? files(path) : [path];
    })
    .filter((path) => /\.(ts|tsx)$/.test(path));
};

describe("module boundaries", () => {
  it("keeps every vertical slice on the five Clean Architecture layers", () => {
    const missingLayers = readdirSync(root)
      .filter((entry) => statSync(join(root, entry)).isDirectory())
      .flatMap((moduleName) => {
        const modulePath = join(root, moduleName);
        return cleanArchitectureLayers
          .filter((layer) => !statSyncSafe(join(modulePath, layer))?.isDirectory())
          .map((layer) => `${moduleName}/${layer}`);
      });

    expect(missingLayers).toEqual([]);
  });

  it("allows cross-slice imports only through PublicAPI", () => {
    const violations = files(root).flatMap((file) => {
      const currentModule = relative(root, file).split(/[\\/]/)[0];
      const source = readFileSync(file, "utf8");
      const matches = [...source.matchAll(forbiddenImport)];

      return matches
        .filter((match) => match[1] !== currentModule)
        .map((match) => `${relative(process.cwd(), file)} imports ${match[0]}`);
    });

    expect(violations).toEqual([]);
  });
});

const statSyncSafe = (path: string) => {
  try {
    return statSync(path);
  } catch {
    return undefined;
  }
};
