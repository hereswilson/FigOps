import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const runbook = () => readFileSync("docs/typescript-performance.md", "utf8");

describe("TypeScript performance runbook", () => {
  it("keeps compiler-performance operations source-backed and actionable", () => {
    const doc = runbook();

    [
      "# TypeScript Performance",
      "pnpm typecheck",
      "pnpm typecheck:diagnostics",
      "pnpm typecheck:diagnostics:all",
      "Types",
      "Instantiations",
      "Memory",
      "Check time",
      "Total time",
      "Hard budgets",
      "Warning budgets",
      "Tracked baselines",
      "scripts/typescript-diagnostics-baseline.json",
      "1.25x",
      "recursive generated DTO wrappers",
      "schema-derived types",
      "generated OpenAPI imports",
      "large `as const satisfies` catalogs",
      "narrow imports",
      "name complex types",
      "project boundaries",
      "https://github.com/microsoft/TypeScript/wiki/Performance",
      "https://github.com/microsoft/TypeScript/wiki/Performance-Tracing",
      "https://www.typescriptlang.org/tsconfig/extendedDiagnostics.html"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
