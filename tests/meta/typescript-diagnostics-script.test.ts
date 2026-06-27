import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildTypeScriptDiagnosticsCompilerArgs,
  buildTypeScriptDiagnosticsBaseline,
  buildTypeScriptSourceComplexityHints,
  buildTypeScriptDiagnosticsReport,
  buildTypeScriptWorkspaceDiagnosticsReport,
  defaultTypeScriptDiagnosticBaselinePath,
  defaultTypeScriptDiagnosticBudgets,
  defaultTypeScriptDiagnosticRegressionThresholds,
  defaultTypeScriptDiagnosticWarningBudgets,
  evaluateTypeScriptDiagnostics,
  loadTypeScriptDiagnosticsBaseline,
  optionalPathFlagValue,
  parseTypeScriptExtendedDiagnostics
} from "../../scripts/check-typescript-diagnostics.mjs";

const sampleExtendedDiagnostics = `
Files:                        1852
Lines of Library:            56382
Lines of Definitions:       455473
Lines of TypeScript:         88113
Identifiers:                634365
Symbols:                    758983
Types:                      173809
Instantiations:             501631
Memory used:               843996K
Check time:                  6.96s
Total time:                 24.40s
`;

describe("TypeScript diagnostics guard", () => {
  it("parses extended diagnostics into stable numeric metrics", () => {
    expect(parseTypeScriptExtendedDiagnostics(sampleExtendedDiagnostics)).toEqual({
      files: 1852,
      types: 173809,
      instantiations: 501631,
      memoryUsedK: 843996,
      checkTimeMs: 6960,
      totalTimeMs: 24400
    });
  });

  it("passes the current split-file baseline with regression headroom", () => {
    const report = buildTypeScriptDiagnosticsReport(sampleExtendedDiagnostics);

    expect(report.ok).toBe(true);
    expect(report.findings).toEqual([]);
    expect(report.budgets).toEqual(defaultTypeScriptDiagnosticBudgets);
    expect(report.warningBudgets).toEqual(defaultTypeScriptDiagnosticWarningBudgets);
  });

  it("warns before hard budgets fail so type-level bloat is visible early", () => {
    const report = evaluateTypeScriptDiagnostics(
      {
        files: 1852,
        types: 230000,
        instantiations: 600000,
        memoryUsedK: 843996,
        checkTimeMs: 6960,
        totalTimeMs: 24400
      },
      defaultTypeScriptDiagnosticBudgets
    );

    expect(report.ok).toBe(true);
    expect(report.findings).toContainEqual(
      expect.objectContaining({
        metric: "types",
        severity: "warning",
        budget: defaultTypeScriptDiagnosticWarningBudgets.types
      })
    );
  });

  it("fails when metrics regress beyond the tracked baseline threshold", () => {
    const report = evaluateTypeScriptDiagnostics(
      {
        files: 1852,
        types: 173809,
        instantiations: 700000,
        memoryUsedK: 843996,
        checkTimeMs: 6960,
        totalTimeMs: 24400
      },
      defaultTypeScriptDiagnosticBudgets,
      {
        baseline: {
          metrics: {
            files: 1852,
            types: 173809,
            instantiations: 500000,
            memoryUsedK: 843996,
            checkTimeMs: 6960,
            totalTimeMs: 24400
          }
        },
        regressionThresholds: defaultTypeScriptDiagnosticRegressionThresholds
      }
    );

    expect(report.ok).toBe(false);
    expect(report.findings).toContainEqual(
      expect.objectContaining({
        metric: "instantiations",
        severity: "error",
        baseline: 500000,
        threshold: defaultTypeScriptDiagnosticRegressionThresholds.instantiations
      })
    );
  });

  it("builds cold diagnostics compiler args with optional project targeting", () => {
    expect(buildTypeScriptDiagnosticsCompilerArgs()).toEqual([
      "--noEmit",
      "--extendedDiagnostics",
      "--pretty",
      "false",
      "--incremental",
      "false"
    ]);
    expect(
      buildTypeScriptDiagnosticsCompilerArgs({ project: "apps/api/tsconfig.json" })
    ).toEqual([
      "--project",
      "apps/api/tsconfig.json",
      "--noEmit",
      "--extendedDiagnostics",
      "--pretty",
      "false",
      "--incremental",
      "false"
    ]);
  });

  it("builds workspace diagnostics reports for each typecheck lane", () => {
    const workspaceReport = buildTypeScriptWorkspaceDiagnosticsReport([
      { label: "root", output: sampleExtendedDiagnostics },
      {
        label: "api",
        output: sampleExtendedDiagnostics.replace("Files:                        1852", "Files: 42")
      }
    ]);

    expect(workspaceReport.ok).toBe(true);
    expect(workspaceReport.targets.map((target) => target.label)).toEqual(["root", "api"]);
    expect(workspaceReport.targets[1]?.metrics.files).toBe(42);
  });

  it("loads and builds per-target TypeScript diagnostics baselines", () => {
    const baseline = loadTypeScriptDiagnosticsBaseline(defaultTypeScriptDiagnosticBaselinePath);
    if (!baseline?.targets) {
      throw new Error("Expected tracked TypeScript diagnostics baseline targets.");
    }

    expect(Object.keys(baseline.targets).sort()).toEqual(["api", "contracts", "root"]);
    expect(baseline.regressionThresholds).toEqual(defaultTypeScriptDiagnosticRegressionThresholds);

    const workspaceReport = buildTypeScriptWorkspaceDiagnosticsReport([
      { label: "root", output: sampleExtendedDiagnostics },
      { label: "api", output: sampleExtendedDiagnostics.replace("Files:                        1852", "Files: 42") }
    ]);
    const generatedBaseline = buildTypeScriptDiagnosticsBaseline(workspaceReport);

    expect(generatedBaseline.targets.root.metrics.instantiations).toBe(501631);
    expect(generatedBaseline.targets.api.metrics.files).toBe(42);
  });

  it("uses the tracked diagnostics baseline when write-baseline has no explicit path", () => {
    expect(
      optionalPathFlagValue(
        ["--all-projects", "--write-baseline"],
        "--write-baseline",
        defaultTypeScriptDiagnosticBaselinePath
      )
    ).toBe(defaultTypeScriptDiagnosticBaselinePath);
    expect(
      optionalPathFlagValue(
        ["--write-baseline", "tmp/custom-baseline.json"],
        "--write-baseline",
        defaultTypeScriptDiagnosticBaselinePath
      )
    ).toBe("tmp/custom-baseline.json");
    expect(
      optionalPathFlagValue(
        ["--write-baseline", "--json"],
        "--write-baseline",
        defaultTypeScriptDiagnosticBaselinePath
      )
    ).toBe(defaultTypeScriptDiagnosticBaselinePath);
    expect(
      optionalPathFlagValue(
        ["--all-projects"],
        "--write-baseline",
        defaultTypeScriptDiagnosticBaselinePath
      )
    ).toBeUndefined();
  });

  it("enables incremental cache for normal typecheck while keeping diagnostics cold", () => {
    const tsconfig = JSON.parse(readFileSync("tsconfig.json", "utf8")) as {
      readonly compilerOptions: {
        readonly incremental?: boolean;
        readonly tsBuildInfoFile?: string;
      };
    };
    const apiTsconfig = JSON.parse(readFileSync("apps/api/tsconfig.json", "utf8")) as {
      readonly compilerOptions: {
        readonly tsBuildInfoFile?: string;
      };
    };
    const contractsTsconfig = JSON.parse(
      readFileSync("packages/contracts/tsconfig.json", "utf8")
    ) as {
      readonly compilerOptions: {
        readonly tsBuildInfoFile?: string;
      };
    };
    const gitignore = readFileSync(".gitignore", "utf8");

    expect(tsconfig.compilerOptions.incremental).toBe(true);
    expect(tsconfig.compilerOptions.tsBuildInfoFile).toBe(".cache/tsconfig.root.tsbuildinfo");
    expect(apiTsconfig.compilerOptions.tsBuildInfoFile).toBe(
      "../../.cache/tsconfig.api.tsbuildinfo"
    );
    expect(contractsTsconfig.compilerOptions.tsBuildInfoFile).toBe(
      "../../.cache/tsconfig.contracts.tsbuildinfo"
    );
    expect(gitignore).toContain(".cache/");
  });

  it("fails when type-level complexity exceeds the budget", () => {
    const report = evaluateTypeScriptDiagnostics(
      {
        files: 1852,
        types: 173809,
        instantiations: 1_200_000,
        memoryUsedK: 843996,
        checkTimeMs: 6960,
        totalTimeMs: 24400
      },
      defaultTypeScriptDiagnosticBudgets
    );

    expect(report.ok).toBe(false);
    expect(report.findings).toContainEqual(
      expect.objectContaining({
        metric: "instantiations",
        actual: 1_200_000,
        budget: defaultTypeScriptDiagnosticBudgets.instantiations
      })
    );
  });

  it("fails when expected compiler metrics disappear from output", () => {
    const report = evaluateTypeScriptDiagnostics(
      {
        files: 1852,
        types: 173809,
        memoryUsedK: 843996,
        checkTimeMs: 6960,
        totalTimeMs: 24400
      },
      defaultTypeScriptDiagnosticBudgets
    );

    expect(report.ok).toBe(false);
    expect(report.findings).toContainEqual(
      expect.objectContaining({
        metric: "instantiations",
        severity: "error"
      })
    );
  });

  it("ranks source patterns that commonly drive TypeScript instantiation cost", () => {
    const sourceHints = buildTypeScriptSourceComplexityHints([
      {
        path: "src/modules/task-management/Infrastructure/ProviderAdapter.ts",
        content: `
          import type { ReadonlyApiDto } from "@core/types/ReadonlyApiDto";
          import type { TaskDto } from "@generated/openapi/provider";
          type TaskResponse = ReadonlyApiDto<TaskDto>;
          type TaskListResponse = ReadonlyApiDto<readonly TaskDto[]>;
        `
      },
      {
        path: "src/core/platform/TrackerProviderKind.ts",
        content: `
          const providers = [
            { kind: "github", capabilities: ["issues", "pullRequests"] }
          ] as const satisfies readonly ProviderCatalogEntry[];
        `
      },
      {
        path: "src/core/effect/ProviderSchemas.ts",
        content: `
          type ProviderPayload = Schema.Schema.Type<typeof ProviderPayloadSchema>;
        `
      },
      {
        path: "src/generated/openapi/github-source-control.ts",
        content: "export type PullRequestDto = { id?: number; title?: string; };\n".repeat(5)
      }
    ]);

    expect(sourceHints.totals).toMatchObject({
      files: 4,
      recursiveReadonlyApiDtoUses: 2,
      effectSchemaDerivedTypes: 1,
      constSatisfiesUses: 1,
      generatedOpenApiImports: 1,
      generatedOpenApiFiles: 1
    });
    expect(sourceHints.hotspots[0]).toMatchObject({
      path: "src/modules/task-management/Infrastructure/ProviderAdapter.ts"
    });
    expect(sourceHints.hotspots[0]?.hints.map((hint) => hint.id)).toContain(
      "recursive-readonly-api-dto"
    );
  });

  it("exposes the diagnostics script as an explicit verification lane", () => {
    const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
      readonly scripts: Record<string, string>;
    };

    expect(packageJson.scripts["typecheck:diagnostics"]).toBe(
      "node scripts/check-typescript-diagnostics.mjs"
    );
    expect(packageJson.scripts["typecheck:diagnostics:all"]).toBe(
      "node scripts/check-typescript-diagnostics.mjs --all-projects"
    );
    expect(packageJson.scripts["verify:full"]).toContain("pnpm typecheck:diagnostics");
  });

  it("keeps separately typechecked workspace projects out of the root typecheck include", () => {
    const tsconfig = JSON.parse(readFileSync("tsconfig.json", "utf8")) as {
      readonly include: readonly string[];
    };
    const packageJson = JSON.parse(readFileSync("package.json", "utf8")) as {
      readonly scripts: Record<string, string>;
    };

    expect(packageJson.scripts.typecheck).toContain("pnpm api:typecheck");
    expect(packageJson.scripts.typecheck).toContain("pnpm contracts:typecheck");
    expect(tsconfig.include).not.toContain("apps");
    expect(tsconfig.include).not.toContain("packages");
  });
});
