#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const defaultTypeScriptDiagnosticBudgets = {
  files: 2500,
  types: 300000,
  instantiations: 900000,
  memoryUsedK: 1300000,
  checkTimeMs: 20000,
  totalTimeMs: 60000
};

export const defaultTypeScriptDiagnosticWarningBudgets = {
  files: 2200,
  types: 220000,
  instantiations: 650000,
  memoryUsedK: 950000,
  checkTimeMs: 12000,
  totalTimeMs: 35000
};

export const defaultTypeScriptDiagnosticRegressionThresholds = {
  files: 1.15,
  types: 1.2,
  instantiations: 1.25,
  memoryUsedK: 1.2,
  checkTimeMs: 1.5,
  totalTimeMs: 1.5
};

export const defaultTypeScriptDiagnosticBaselinePath =
  "scripts/typescript-diagnostics-baseline.json";

const metricParsers = [
  ["files", /^Files:\s+([\d,]+)/m, "count"],
  ["types", /^Types:\s+([\d,]+)/m, "count"],
  ["instantiations", /^Instantiations:\s+([\d,]+)/m, "count"],
  ["memoryUsedK", /^Memory used:\s+([\d,]+)K/m, "count"],
  ["checkTimeMs", /^Check time:\s+([\d.]+)s/m, "seconds"],
  ["totalTimeMs", /^Total time:\s+([\d.]+)s/m, "seconds"]
];

const sourceFileExtensions = new Set([".ts", ".tsx", ".mts", ".cts"]);
const excludedSourceDirectories = new Set([
  ".git",
  ".turbo",
  ".wrangler",
  "build",
  "coverage",
  "dist",
  "node_modules"
]);

const defaultSourceRoots = ["src", "apps", "packages", "tests", "scripts"];

export const defaultTypeScriptDiagnosticTargets = [
  { label: "root" },
  { label: "api", project: "apps/api/tsconfig.json" },
  { label: "contracts", project: "packages/contracts/tsconfig.json" }
];

const sourceComplexityRules = [
  {
    id: "recursive-readonly-api-dto",
    pattern: /\bReadonlyApiDto\s*</g,
    totalKey: "recursiveReadonlyApiDtoUses",
    weight: 12,
    message:
      "Recursive generated DTO wrappers can multiply conditional and mapped type instantiations."
  },
  {
    id: "effect-schema-derived-types",
    pattern: /\bSchema\.Schema\.Type\s*<\s*typeof\b/g,
    totalKey: "effectSchemaDerivedTypes",
    weight: 7,
    message:
      "Repeated Effect schema derived types can be expensive when applied to large schemas."
  },
  {
    id: "const-satisfies-catalog",
    pattern: /\bas const\s+satisfies\b/g,
    totalKey: "constSatisfiesUses",
    weight: 6,
    message:
      "Large literal catalogs checked with as const satisfies can increase relationship checking."
  },
  {
    id: "generated-openapi-import",
    pattern: /@generated\/openapi|generated\/openapi/g,
    totalKey: "generatedOpenApiImports",
    weight: 5,
    message:
      "Direct generated OpenAPI imports pull large generated type surfaces into the current program."
  }
];

const normalizeSourcePath = (path) => path.replace(/\\/g, "/");

const countMatches = (content, pattern) => {
  const matches = content.match(pattern);
  return matches ? matches.length : 0;
};

const countLines = (content) => {
  if (content.length === 0) {
    return 0;
  }

  return content.split(/\r\n|\r|\n/).length;
};

export const parseTypeScriptExtendedDiagnostics = (output) =>
  metricParsers.reduce((metrics, [key, pattern, unit]) => {
    const match = output.match(pattern);
    if (!match) {
      return metrics;
    }

    const numericValue = Number(match[1].replace(/,/g, ""));
    return {
      ...metrics,
      [key]: unit === "seconds" ? Math.round(numericValue * 1000) : numericValue
    };
  }, {});

export const evaluateTypeScriptDiagnostics = (
  metrics,
  budgets = defaultTypeScriptDiagnosticBudgets,
  options = {}
) => {
  const warningBudgets =
    options.warningBudgets ?? defaultTypeScriptDiagnosticWarningBudgets;
  const regressionThresholds =
    options.regressionThresholds ?? defaultTypeScriptDiagnosticRegressionThresholds;
  const baselineMetrics = options.baseline?.metrics ?? options.baseline;
  const findings = Object.entries(budgets).flatMap(([metric, budget]) => {
    const actual = metrics[metric];
    if (typeof actual !== "number") {
      return [
        {
          metric,
          severity: "error",
          message: `${metric} was missing from TypeScript extended diagnostics output.`
        }
      ];
    }

    if (actual <= budget) {
      return [];
    }

    return [
      {
        metric,
        severity: "error",
        actual,
        budget,
        message: `${metric} exceeded TypeScript diagnostics budget (${actual} > ${budget}).`
      }
    ];
  });
  const warningFindings = Object.entries(warningBudgets).flatMap(([metric, budget]) => {
    const actual = metrics[metric];
    const hardBudget = budgets[metric];

    if (
      typeof actual !== "number" ||
      typeof hardBudget !== "number" ||
      actual <= budget ||
      actual > hardBudget
    ) {
      return [];
    }

    return [
      {
        metric,
        severity: "warning",
        actual,
        budget,
        message: `${metric} exceeded TypeScript diagnostics warning budget (${actual} > ${budget}).`
      }
    ];
  });
  const regressionFindings = Object.entries(baselineMetrics ?? {}).flatMap(
    ([metric, baseline]) => {
      const actual = metrics[metric];
      const threshold = regressionThresholds[metric];

      if (
        typeof actual !== "number" ||
        typeof baseline !== "number" ||
        typeof threshold !== "number"
      ) {
        return [];
      }

      const allowed = Math.ceil(baseline * threshold);
      if (actual <= allowed) {
        return [];
      }

      return [
        {
          metric,
          severity: "error",
          actual,
          baseline,
          threshold,
          allowed,
          message: `${metric} regressed beyond TypeScript diagnostics baseline (${actual} > ${allowed}; baseline ${baseline}, threshold ${threshold}x).`
        }
      ];
    }
  );
  const allFindings = [...findings, ...warningFindings, ...regressionFindings];

  return {
    ok: allFindings.every((finding) => finding.severity !== "error"),
    baseline: baselineMetrics,
    budgets,
    warningBudgets,
    regressionThresholds,
    metrics,
    findings: allFindings
  };
};

export const buildTypeScriptSourceComplexityHints = (sourceFiles) => {
  const totals = {
    files: sourceFiles.length,
    linesOfTypeScript: 0,
    sourceFilesWithHints: 0,
    recursiveReadonlyApiDtoUses: 0,
    effectSchemaDerivedTypes: 0,
    constSatisfiesUses: 0,
    generatedOpenApiImports: 0,
    generatedOpenApiFiles: 0,
    generatedOpenApiLines: 0
  };

  const hotspots = sourceFiles
    .map((sourceFile) => {
      const path = normalizeSourcePath(sourceFile.path);
      const lineCount = countLines(sourceFile.content);
      totals.linesOfTypeScript += lineCount;

      if (path.includes("src/generated/openapi/")) {
        totals.generatedOpenApiFiles += 1;
        totals.generatedOpenApiLines += lineCount;
      }

      const hints = sourceComplexityRules.flatMap((rule) => {
        const count = countMatches(sourceFile.content, rule.pattern);
        totals[rule.totalKey] += count;

        if (count === 0) {
          return [];
        }

        return [
          {
            id: rule.id,
            count,
            weight: rule.weight,
            score: count * rule.weight,
            message: rule.message
          }
        ];
      });

      if (hints.length === 0) {
        return undefined;
      }

      totals.sourceFilesWithHints += 1;

      return {
        path,
        lineCount,
        score: hints.reduce((score, hint) => score + hint.score, 0),
        hints
      };
    })
    .filter(Boolean)
    .sort((left, right) => right.score - left.score || right.lineCount - left.lineCount);

  return {
    totals,
    hotspots
  };
};

const readSourceFileIfPresent = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
};

const collectTypeScriptSourceFilesFromDirectory = (directory) => {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  return entries.flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (excludedSourceDirectories.has(entry.name)) {
        return [];
      }

      return collectTypeScriptSourceFilesFromDirectory(fullPath);
    }

    if (!entry.isFile() || !sourceFileExtensions.has(extname(entry.name))) {
      return [];
    }

    const content = readSourceFileIfPresent(fullPath);
    if (typeof content !== "string") {
      return [];
    }

    return [
      {
        path: fullPath,
        content
      }
    ];
  });
};

export const collectTypeScriptSourceFiles = (
  roots = defaultSourceRoots,
  basePath = process.cwd()
) =>
  roots.flatMap((root) => {
    const absolutePath = resolve(basePath, root);
    let stats;
    try {
      stats = statSync(absolutePath);
    } catch {
      return [];
    }

    if (stats.isDirectory()) {
      return collectTypeScriptSourceFilesFromDirectory(absolutePath).map((sourceFile) => ({
        path: normalizeSourcePath(sourceFile.path).replace(
          `${normalizeSourcePath(resolve(basePath))}/`,
          ""
        ),
        content: sourceFile.content
      }));
    }

    if (stats.isFile() && sourceFileExtensions.has(extname(absolutePath))) {
      const content = readSourceFileIfPresent(absolutePath);
      return typeof content === "string"
        ? [
            {
              path: normalizeSourcePath(absolutePath).replace(
                `${normalizeSourcePath(resolve(basePath))}/`,
                ""
              ),
              content
            }
          ]
        : [];
    }

    return [];
  });

const normalizeDiagnosticsOptions = (budgetsOrOptions) => {
  if (!budgetsOrOptions || Object.values(budgetsOrOptions).every((value) => typeof value === "number")) {
    return {
      budgets: budgetsOrOptions ?? defaultTypeScriptDiagnosticBudgets
    };
  }

  return {
    budgets: budgetsOrOptions.budgets ?? defaultTypeScriptDiagnosticBudgets,
    warningBudgets:
      budgetsOrOptions.warningBudgets ?? defaultTypeScriptDiagnosticWarningBudgets,
    baseline: budgetsOrOptions.baseline,
    regressionThresholds:
      budgetsOrOptions.regressionThresholds ?? defaultTypeScriptDiagnosticRegressionThresholds
  };
};

export const buildTypeScriptDiagnosticsReport = (output, budgetsOrOptions, sourceFiles) => {
  const options = normalizeDiagnosticsOptions(budgetsOrOptions);
  const report = evaluateTypeScriptDiagnostics(
    parseTypeScriptExtendedDiagnostics(output),
    options.budgets,
    options
  );
  if (!sourceFiles) {
    return report;
  }

  return {
    ...report,
    sourceComplexity: buildTypeScriptSourceComplexityHints(sourceFiles)
  };
};

const baselineForTarget = (baseline, label) => {
  if (!baseline) {
    return undefined;
  }

  return baseline.targets?.[label] ?? baseline[label] ?? baseline;
};

export const buildTypeScriptWorkspaceDiagnosticsReport = (targetOutputs, budgetsOrOptions) => {
  const options = normalizeDiagnosticsOptions(budgetsOrOptions);
  const targets = targetOutputs.map((targetOutput) => ({
    label: targetOutput.label,
    ...buildTypeScriptDiagnosticsReport(
      targetOutput.output,
      {
        ...options,
        baseline: baselineForTarget(options.baseline, targetOutput.label)
      },
      targetOutput.sourceFiles
    )
  }));

  return {
    ok: targets.every((target) => target.ok),
    targets
  };
};

export const loadTypeScriptDiagnosticsBaseline = (
  path = defaultTypeScriptDiagnosticBaselinePath,
  basePath = process.cwd()
) => {
  const absolutePath = resolve(basePath, path);
  try {
    return JSON.parse(readFileSync(absolutePath, "utf8"));
  } catch {
    return undefined;
  }
};

export const buildTypeScriptDiagnosticsBaseline = (workspaceReport) => ({
  version: 1,
  updatedAt: new Date().toISOString(),
  regressionThresholds: defaultTypeScriptDiagnosticRegressionThresholds,
  targets: Object.fromEntries(
    workspaceReport.targets.map((target) => [
      target.label,
      {
        metrics: target.metrics
      }
    ])
  )
});

export const buildTypeScriptDiagnosticsCompilerArgs = (target = {}) => [
  ...(target.project ? ["--project", target.project] : []),
  "--noEmit",
  "--extendedDiagnostics",
  "--pretty",
  "false",
  "--incremental",
  "false"
];

export const valueAfterFlag = (args, flag) => {
  const index = args.indexOf(flag);
  if (index === -1) {
    return undefined;
  }

  const value = args[index + 1];
  return !value || value.startsWith("--") ? undefined : value;
};

export const optionalPathFlagValue = (args, flag, defaultPath) =>
  args.includes(flag) ? valueAfterFlag(args, flag) ?? defaultPath : undefined;

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const valueAfter = (flag) => valueAfterFlag(args, flag);

const runTypeScriptDiagnostics = (target = {}) => {
  const result = spawnSync(
    "pnpm",
    ["-s", "exec", "tsc", ...buildTypeScriptDiagnosticsCompilerArgs(target)],
    { encoding: "utf8", shell: process.platform === "win32" }
  );

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (result.error) {
    throw new Error(
      `Failed to start TypeScript diagnostics for ${target.label ?? "root"}: ${
        result.error.message
      }`
    );
  }
  if ((result.status ?? 1) !== 0) {
    process.stdout.write(output);
    throw new Error(
      `TypeScript diagnostics for ${target.label ?? "root"} failed with exit code ${
        result.status ?? 1
      }.`
    );
  }

  return output;
};

const metricLine = (report, metric, label, suffix = "") => {
  const warningBudget = report.warningBudgets?.[metric];
  const warningText = warningBudget ? `; warning ${warningBudget}${suffix}` : "";
  return `${label}: ${report.metrics[metric]}${suffix} / ${report.budgets[metric]}${suffix}${warningText}`;
};

const formatSummary = (report) => {
  const lines = [
    "TypeScript diagnostics budget check",
    metricLine(report, "files", "Files"),
    metricLine(report, "types", "Types"),
    metricLine(report, "instantiations", "Instantiations"),
    metricLine(report, "memoryUsedK", "Memory", "K"),
    metricLine(report, "checkTimeMs", "Check time", "ms"),
    metricLine(report, "totalTimeMs", "Total time", "ms")
  ];

  if (report.sourceComplexity) {
    lines.push(
      "Source complexity hints:",
      `TypeScript source files scanned: ${report.sourceComplexity.totals.files}`,
      `Generated OpenAPI files: ${report.sourceComplexity.totals.generatedOpenApiFiles}`,
      `Generated OpenAPI lines: ${report.sourceComplexity.totals.generatedOpenApiLines}`,
      ...report.sourceComplexity.hotspots.slice(0, 8).map((hotspot) => {
        const hintSummary = hotspot.hints
          .map((hint) => `${hint.id}=${hint.count}`)
          .join(", ");
        return `- ${hotspot.path} (score ${hotspot.score}; ${hintSummary})`;
      })
    );
  }

  if (report.findings.length > 0) {
    lines.push(
      "Findings:",
      ...report.findings.map((finding) => `- [${finding.severity}] ${finding.message}`)
    );
  }

  return `${lines.join("\n")}\n`;
};

const formatWorkspaceSummary = (workspaceReport) =>
  `${workspaceReport.targets
    .map((targetReport) => `${targetReport.label}\n${formatSummary(targetReport).trimEnd()}`)
    .join("\n\n")}\n`;

const isExecutedDirectly = () => {
  const entrypoint = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : "";
  return import.meta.url === entrypoint;
};

if (isExecutedDirectly()) {
  try {
    const sourceFiles = hasFlag("--skip-source-scan")
      ? undefined
      : collectTypeScriptSourceFiles();
    const baseline = hasFlag("--skip-baseline")
      ? undefined
      : loadTypeScriptDiagnosticsBaseline(
          valueAfter("--baseline") ?? defaultTypeScriptDiagnosticBaselinePath
        );
    const report = hasFlag("--all-projects")
      ? buildTypeScriptWorkspaceDiagnosticsReport(
          defaultTypeScriptDiagnosticTargets.map((target) => ({
            label: target.label,
            output: runTypeScriptDiagnostics(target),
            sourceFiles: target.label === "root" ? sourceFiles : undefined
          })),
          { baseline }
        )
      : buildTypeScriptDiagnosticsReport(
          runTypeScriptDiagnostics({
            label: valueAfter("--label") ?? "root",
            project: valueAfter("--project")
          }),
          {
            baseline: baselineForTarget(baseline, valueAfter("--label") ?? "root")
          },
          sourceFiles
        );
    const baselineWritePath = optionalPathFlagValue(
      args,
      "--write-baseline",
      defaultTypeScriptDiagnosticBaselinePath
    );
    if (baselineWritePath) {
      const workspaceReport =
        "targets" in report
          ? report
          : {
              targets: [
                {
                  label: valueAfter("--label") ?? "root",
                  ...report
                }
              ]
            };
      const absolutePath = resolve(baselineWritePath);
      mkdirSync(dirname(absolutePath), { recursive: true });
      writeFileSync(
        absolutePath,
        `${JSON.stringify(buildTypeScriptDiagnosticsBaseline(workspaceReport), null, 2)}\n`
      );
    }
    const writePath = valueAfter("--write");
    if (writePath) {
      const absolutePath = resolve(writePath);
      mkdirSync(dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, `${JSON.stringify(report, null, 2)}\n`);
    }

    if (hasFlag("--json")) {
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    } else {
      process.stdout.write(
        "targets" in report ? formatWorkspaceSummary(report) : formatSummary(report)
      );
    }

    process.exit(report.ok ? 0 : 1);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

export const scriptPath = fileURLToPath(import.meta.url);
