import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sourceFiles = collectSourceFiles("src");

describe("configuration hardcoding governance", () => {
  it("keeps documentation diagnostics routed through settings instead of a fixed provider", () => {
    const settingsSource = sourceFiles
      .filter((file) => file.includes("settings-management"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");

    expect(settingsSource).not.toMatch(
      /case\s+"documentation"[\s\S]{0,160}return\s+"confluence"/
    );
  });

  it("keeps codegen defaults centralized instead of raw fallback literals", () => {
    const codegenSource = sourceFiles
      .filter((file) => file.includes("code-generation"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");

    expect(codegenSource).not.toMatch(/query\.framework\s*\?\?\s*"mui"/);
    expect(codegenSource).not.toMatch(/\?\?\s*"mudBlazor"/);
    expect(codegenSource).toContain("defaultCodegenFramework");
  });
});

function collectSourceFiles(root: string): readonly string[] {
  return readdirSync(root).flatMap((entry) => {
    const path = join(root, entry);
    const stats = statSync(path);

    if (stats.isDirectory()) {
      return collectSourceFiles(path);
    }

    return /\.(ts|tsx)$/.test(entry) ? [path] : [];
  });
}
