#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const requiredPerformanceReportBasenames = [
  "workflow-latest",
  "e2e-workflow-latest",
  "hot-path-latest",
  "domain-core-latest",
  "infrastructure-provider-latest",
  "ui-latest",
  "backend",
  "backend-indexed-session-lookup",
  "backend-observed-error",
  "system-load-burst",
  "system-spike-oversized-payloads",
  "system-recovery-job-polling"
];

const performanceEvidenceInputPaths = [
  "src",
  "apps",
  "packages",
  "tests/performance",
  "scripts/write-performance-evidence.mjs",
  "package.json",
  "pnpm-lock.yaml",
  "vitest.config.ts",
  "vitest.config.node.ts",
  "vitest.config.browser.ts",
  "vitest.workspace.ts"
];

const ignoredSourceDirectories = new Set([
  ".git",
  ".turbo",
  ".wrangler",
  "coverage",
  "dist",
  "node_modules",
  "playwright-report",
  "reports",
  "test-results"
]);

export const buildPerformanceEvidence = ({
  generatedAt = new Date().toISOString(),
  reportsRoot = join(process.cwd(), "reports", "performance"),
  sourceRoot = process.cwd()
} = {}) => {
  const newestInput = collectNewestPerformanceInput({ sourceRoot });

  return {
    generatedAt,
    reportsRoot,
    sourceRoot,
    reports: collectPerformanceReports({ reportsRoot, newestInput })
  };
};

export const collectPerformanceReports = ({
  reportsRoot = join(process.cwd(), "reports", "performance"),
  newestInput = undefined
} = {}) =>
  requiredPerformanceReportBasenames.map((basename) =>
    collectPerformanceReportPair({ basename, reportsRoot, newestInput })
  );

export const renderPerformanceEvidenceMarkdown = (evidence) =>
  [
    "# Generated Performance Evidence",
    "",
    `Generated at: ${evidence.generatedAt}`,
    `Reports root: ${evidence.reportsRoot}`,
    `Source root: ${evidence.sourceRoot ?? "unknown"}`,
    "",
    "| report | status | freshness | newest input | newest input timestamp | entries | highest bottleneck score | markdown sha256 | markdown size bytes | markdown timestamp | json sha256 | json size bytes | json timestamp |",
    "| --- | --- | --- | --- | --- | ---: | ---: | --- | ---: | --- | --- | ---: | --- |",
    ...evidence.reports.map(
      (report) =>
        `| ${escapeMarkdownCell(report.basename)} | ${report.status} | ${report.freshnessStatus ?? "unknown"} | ${escapeMarkdownCell(report.newestInputPath ?? "pending")} | ${report.newestInputTimestamp ?? "pending"} | ${report.entryCount ?? "pending"} | ${report.highestBottleneckScore ?? "pending"} | ${report.markdown?.sha256 ?? "pending"} | ${report.markdown?.sizeBytes ?? "pending"} | ${report.markdown?.timestamp ?? "pending"} | ${report.json?.sha256 ?? "pending"} | ${report.json?.sizeBytes ?? "pending"} | ${report.json?.timestamp ?? "pending"} |`
    ),
    ""
  ].join("\n");

const collectPerformanceReportPair = ({ basename, reportsRoot, newestInput }) => {
  const markdownPath = join(reportsRoot, `${basename}.md`);
  const jsonPath = join(reportsRoot, `${basename}.json`);
  const markdown = collectArtifact(markdownPath);
  const json = collectArtifact(jsonPath);
  const freshness = reportFreshness({ markdown, json, newestInput });

  if (!markdown || !json) {
    return {
      basename,
      status: "missing",
      ...freshness,
      markdown,
      json,
      entryCount: undefined,
      highestBottleneckScore: undefined
    };
  }

  const parsedJson = parseReportJson(jsonPath);

  return {
    basename,
    status: "present",
    ...freshness,
    markdown,
    json,
    entryCount: parsedJson.entries.length,
    highestBottleneckScore: Math.max(
      0,
      ...parsedJson.entries.map((entry) =>
        typeof entry.bottleneckScore === "number" ? entry.bottleneckScore : 0
      )
    )
  };
};

const reportFreshness = ({ markdown, json, newestInput }) => {
  if (!newestInput) {
    return {
      freshnessStatus: "unknown",
      newestInputPath: undefined,
      newestInputTimestamp: undefined
    };
  }

  if (!markdown || !json) {
    return {
      freshnessStatus: "unknown",
      newestInputPath: newestInput.path,
      newestInputTimestamp: newestInput.mtime.toISOString()
    };
  }

  const newestInputTime = newestInput.mtime.getTime();
  const oldestReportTime = Math.min(Date.parse(markdown.timestamp), Date.parse(json.timestamp));

  return {
    freshnessStatus: oldestReportTime >= newestInputTime ? "fresh" : "stale",
    newestInputPath: newestInput.path,
    newestInputTimestamp: newestInput.mtime.toISOString()
  };
};

const collectArtifact = (path) => {
  if (!existsSync(path)) {
    return undefined;
  }

  const bytes = readFileSync(path);
  const stats = statSync(path);

  return {
    path,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    sizeBytes: stats.size,
    timestamp: stats.mtime.toISOString()
  };
};

const parseReportJson = (path) => {
  const parsed = JSON.parse(readFileSync(path, "utf8"));

  if (!parsed || !Array.isArray(parsed.entries)) {
    throw new Error(`Performance report JSON must include an entries array: ${path}`);
  }

  return parsed;
};

const collectNewestPerformanceInput = ({
  sourceRoot = process.cwd(),
  inputPaths = performanceEvidenceInputPaths
} = {}) => {
  const root = resolve(sourceRoot);
  let newestInput;

  inputPaths.forEach((inputPath) => {
    const absolutePath = resolve(root, inputPath);

    if (!existsSync(absolutePath)) {
      return;
    }

    newestInput = collectNewestInputFromPath({ absolutePath, root, newestInput });
  });

  return newestInput;
};

const collectNewestInputFromPath = ({ absolutePath, root, newestInput }) => {
  const stats = statSync(absolutePath);

  if (stats.isDirectory()) {
    const directoryName = relative(root, absolutePath).split(/[\\/]/).at(-1);

    if (ignoredSourceDirectories.has(directoryName)) {
      return newestInput;
    }

    return readdirSync(absolutePath, { withFileTypes: true }).reduce(
      (currentNewestInput, entry) =>
        collectNewestInputFromPath({
          absolutePath: join(absolutePath, entry.name),
          root,
          newestInput: currentNewestInput
        }),
      newestInput
    );
  }

  if (!stats.isFile()) {
    return newestInput;
  }

  const candidate = {
    path: relative(root, absolutePath).replaceAll("\\", "/"),
    mtime: stats.mtime
  };

  if (!newestInput || candidate.mtime.getTime() > newestInput.mtime.getTime()) {
    return candidate;
  }

  return newestInput;
};

const assertRequiredReportsPresent = (reports) => {
  const missingReports = reports
    .filter((report) => report.status !== "present")
    .flatMap((report) => [
      ...(report.markdown ? [] : [`${report.basename}.md`]),
      ...(report.json ? [] : [`${report.basename}.json`])
    ]);

  if (missingReports.length > 0) {
    throw new Error(`Missing required performance reports: ${missingReports.join(", ")}`);
  }
};

const assertRequiredReportsFresh = (reports) => {
  const staleReports = reports
    .filter((report) => report.status === "present" && report.freshnessStatus === "stale")
    .map((report) => `${report.basename} (newest input ${report.newestInputPath ?? "unknown"})`);

  if (staleReports.length > 0) {
    throw new Error(`Stale required performance reports: ${staleReports.join(", ")}`);
  }
};

const parseCliOptions = (args) => {
  const getValue = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? undefined : args[index + 1];
  };

  return {
    json: args.includes("--json"),
    requireReports: args.includes("--require-reports"),
    write: args.includes("--write"),
    outputPath: getValue("--output") ?? "reports/performance-evidence.md",
    reportsRoot: getValue("--reports-root") ?? join(process.cwd(), "reports", "performance"),
    sourceRoot: getValue("--source-root") ?? process.cwd()
  };
};

const runCli = (args) => {
  const options = parseCliOptions(args);
  const evidence = buildPerformanceEvidence({
    reportsRoot: resolve(options.reportsRoot),
    sourceRoot: resolve(options.sourceRoot)
  });

  if (options.requireReports) {
    assertRequiredReportsPresent(evidence.reports);
    assertRequiredReportsFresh(evidence.reports);
  }

  if (options.json) {
    process.stdout.write(`${JSON.stringify(evidence, null, 2)}\n`);
    return;
  }

  const markdown = renderPerformanceEvidenceMarkdown(evidence);

  if (options.write) {
    mkdirSync(dirname(options.outputPath), { recursive: true });
    writeFileSync(options.outputPath, markdown);
  }

  process.stdout.write(markdown);
};

const escapeMarkdownCell = (value) => String(value).replaceAll("|", "\\|");

const isMainModule =
  process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isMainModule) {
  runCli(process.argv.slice(2));
}
