#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const valueAfter = (flag) => {
  const index = args.indexOf(flag);
  return index === -1 ? undefined : args[index + 1];
};
const valuesAfter = (flag) =>
  args.flatMap((arg, index) => (arg === flag && args[index + 1] ? [args[index + 1]] : []));

const workspaceMode = hasFlag("--workspace") && !valueAfter("--package");
const packagePath = resolve(process.cwd(), valueAfter("--package") ?? "package.json");
const packageManifests = workspaceMode
  ? collectWorkspacePackageManifests(process.cwd())
  : [readPackageManifest(packagePath, process.cwd())];
const packageJson = packageManifests[0].packageJson;
const internalWorkspacePackageNames = new Set(
  packageManifests.map((manifest) => manifest.packageJson.name).filter(Boolean)
);
const dependencies = packageManifests.flatMap((manifest) =>
  collectDependencyEntries(
    manifest.packageJson,
    manifest.packagePath,
    internalWorkspacePackageNames
  )
);
const scriptPinFindings = packageManifests.flatMap((manifest) =>
  collectScriptPinFindings(manifest.packageJson, manifest.packagePath)
);
const outdatedFile = valueAfter("--outdated-file");
const mode = outdatedFile ? "fixture" : hasFlag("--live") ? "live" : "local";
const outdatedPayload = outdatedFile
  ? JSON.parse(readFileSync(resolve(process.cwd(), outdatedFile), "utf8"))
  : hasFlag("--live")
    ? readLiveOutdatedPayload()
    : {};

const exactPinFindings = dependencies.flatMap((dependency) => exactPinFindingFor(dependency));
const lockfileProvenance = collectLockfileProvenance({
  internalWorkspacePackageNames,
  packageManifests,
  rootDir: process.cwd()
});

const updateCandidates = normalizeOutdatedPayload(outdatedPayload).map((candidate) =>
  classifyUpdateCandidate(candidate)
);

const report = {
  generatedAt: new Date().toISOString(),
  hasBlockingFindings:
    exactPinFindings.length > 0 ||
    lockfileProvenance.findings.length > 0 ||
    scriptPinFindings.length > 0 ||
    (hasFlag("--fail-on-outdated") && updateCandidates.length > 0),
  mode,
  packageName: packageJson.name ?? "unknown",
  exactPinFindings,
  lockfileProvenance,
  scriptPinFindings,
  updateCandidates,
  workspacePackages: packageManifests.map((manifest) => {
    const manifestDependencies = collectDependencyEntries(
      manifest.packageJson,
      manifest.packagePath,
      internalWorkspacePackageNames
    );
    const manifestFindings = manifestDependencies.flatMap((dependency) =>
      exactPinFindingFor(dependency)
    );

    return {
      exactPinnedDependencies: manifestDependencies.length - manifestFindings.length,
      name: manifest.packageJson.name ?? "unknown",
      packagePath: manifest.packagePath,
      scripts: Object.keys(manifest.packageJson.scripts ?? {}).length,
      totalDependencies: manifestDependencies.length
    };
  }),
  summary: {
    currentDependencies: updateCandidates.filter((candidate) => candidate.updateType === "current")
      .length,
    exactPinnedDependencies: dependencies.length - exactPinFindings.length,
    majorUpdates: updateCandidates.filter((candidate) => candidate.updateType === "major").length,
    minorUpdates: updateCandidates.filter((candidate) => candidate.updateType === "minor").length,
    patchUpdates: updateCandidates.filter((candidate) => candidate.updateType === "patch").length,
    totalDependencies: dependencies.length,
    updateCandidates: updateCandidates.length,
    workspacePackages: packageManifests.length
  }
};

if (hasFlag("--json")) {
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
} else {
  process.stdout.write(formatMarkdownReport(report));
}

if (report.hasBlockingFindings) {
  process.exitCode = 1;
}

function readPackageManifest(packageJsonPath, rootDir) {
  const resolvedPath = resolve(packageJsonPath);

  return {
    packageJson: JSON.parse(readFileSync(resolvedPath, "utf8")),
    packagePath: normalizePath(relative(rootDir, resolvedPath) || "package.json")
  };
}

function collectWorkspacePackageManifests(rootDir) {
  const workspacePath = resolve(rootDir, "pnpm-workspace.yaml");
  const patterns = existsSync(workspacePath)
    ? parseWorkspacePackagePatterns(readFileSync(workspacePath, "utf8"))
    : ["."];
  const packagePaths = [
    ...new Set(patterns.flatMap((pattern) => expandWorkspacePattern(rootDir, pattern)))
  ];

  return packagePaths
    .filter((candidate) => existsSync(candidate))
    .map((candidate) => readPackageManifest(candidate, rootDir));
}

function parseWorkspacePackagePatterns(workspaceYaml) {
  const lines = workspaceYaml.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "packages:");
  if (start < 0) {
    return ["."];
  }

  const patterns = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "") {
      break;
    }
    if (!line.startsWith(" ")) {
      break;
    }
    const match = line.match(/^\s*-\s*["']?([^"']+)["']?\s*$/);
    if (match) {
      patterns.push(match[1]);
    }
  }

  return patterns.length > 0 ? patterns : ["."];
}

function expandWorkspacePattern(rootDir, pattern) {
  if (pattern === ".") {
    return [resolve(rootDir, "package.json")];
  }

  if (!pattern.includes("*")) {
    return [resolve(rootDir, pattern, "package.json")];
  }

  const [base] = pattern.split("*");
  const baseDir = resolve(rootDir, base);
  if (!existsSync(baseDir) || !statSync(baseDir).isDirectory()) {
    return [];
  }

  return readdirSync(baseDir)
    .map((entry) => resolve(baseDir, entry))
    .filter((entryPath) => statSync(entryPath).isDirectory())
    .map((entryPath) => join(entryPath, "package.json"));
}

function collectDependencyEntries(pkg, packagePath = "package.json", internalWorkspacePackageNames = new Set()) {
  return [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies"
  ].flatMap((dependencyType) =>
    Object.entries(pkg[dependencyType] ?? {}).map(([name, specifier]) => ({
      dependencyType,
      name,
      packagePath,
      isInternalWorkspaceDependency:
        String(specifier).startsWith("workspace:") && internalWorkspacePackageNames.has(name),
      specifier
    }))
  );
}

function exactPinFindingFor(dependency) {
  if (dependency.isInternalWorkspaceDependency) {
    return [];
  }

  if (String(dependency.specifier).startsWith("workspace:")) {
    return [
      {
        dependencyType: dependency.dependencyType,
        name: dependency.name,
        packagePath: dependency.packagePath,
        reason: "Workspace dependency specs are only allowed for internal workspace packages.",
        specifier: dependency.specifier
      }
    ];
  }

  return isExactVersionSpecifier(dependency.specifier)
    ? []
    : [
        {
          dependencyType: dependency.dependencyType,
          name: dependency.name,
          packagePath: dependency.packagePath,
          reason: "Dependency specs must be exact versions before update review.",
          specifier: dependency.specifier
        }
      ];
}

function isExactVersionSpecifier(specifier) {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(specifier);
}

function collectScriptPinFindings(pkg, packagePath) {
  return Object.entries(pkg.scripts ?? {}).flatMap(([scriptName, script]) =>
    [...String(script).matchAll(/\bpnpm\s+dlx\s+((?:@[^/\s@]+\/)?[^@\s]+)(?:@([^\s]+))?/g)]
      .filter((match) => !isExactVersionSpecifier(match[2]))
      .map((match) => ({
        packagePath,
        packageName: match[1],
        reason: "pnpm dlx tools must use exact versions before update review.",
        script: scriptName,
        specifier: match[2] ?? "missing"
      }))
  );
}

function collectLockfileProvenance({
  internalWorkspacePackageNames,
  packageManifests,
  rootDir
}) {
  const lockfilePath = resolve(rootDir, "pnpm-lock.yaml");
  const relativeLockfilePath = "pnpm-lock.yaml";

  if (!existsSync(lockfilePath)) {
    return {
      findings: [
        {
          path: relativeLockfilePath,
          reason: "pnpm-lock.yaml is required so dependency resolution stays committed and reviewable."
        }
      ],
      path: relativeLockfilePath,
      status: "missing"
    };
  }

  const lockfileText = readFileSync(lockfilePath, "utf8");
  const importers = parsePnpmLockImporters(lockfileText);
  const findings = packageManifests.flatMap((manifest) => {
    const importer = importerPathForPackageManifest(manifest.packagePath);
    const lockedImporter = importers.get(importer);

    if (!lockedImporter) {
      return [
        {
          importer,
          packagePath: manifest.packagePath,
          reason: "Workspace package manifest is missing from pnpm-lock importers."
        }
      ];
    }

    return collectDependencyEntries(
      manifest.packageJson,
      manifest.packagePath,
      internalWorkspacePackageNames
    ).flatMap((dependency) => {
      const lockedSpecifier = lockedImporter[dependency.dependencyType]?.get(dependency.name);

      if (lockedSpecifier === undefined) {
        return [
          {
            dependency: dependency.name,
            dependencyType: dependency.dependencyType,
            importer,
            manifestSpecifier: dependency.specifier,
            packagePath: dependency.packagePath,
            reason: "Manifest dependency is missing from pnpm-lock importer."
          }
        ];
      }

      return String(lockedSpecifier) === String(dependency.specifier)
        ? []
        : [
            {
              dependency: dependency.name,
              dependencyType: dependency.dependencyType,
              importer,
              lockfileSpecifier: lockedSpecifier,
              manifestSpecifier: dependency.specifier,
              packagePath: dependency.packagePath,
              reason: "Manifest dependency specifier does not match pnpm-lock importer specifier."
            }
          ];
    });
  });
  const stats = statSync(lockfilePath);

  return {
    findings,
    path: relativeLockfilePath,
    sha256: createHash("sha256").update(lockfileText).digest("hex"),
    sizeBytes: stats.size,
    status: findings.length > 0 ? "drifted" : "synchronized",
    timestamp: stats.mtime.toISOString()
  };
}

function importerPathForPackageManifest(packagePath) {
  if (packagePath === "package.json") {
    return ".";
  }

  return normalizePath(packagePath.replace(/\/package\.json$/, ""));
}

function parsePnpmLockImporters(lockfileText) {
  const importers = new Map();
  let insideImporters = false;
  let currentImporter;
  let currentSection;
  let currentPackageName;

  for (const line of lockfileText.split(/\r?\n/)) {
    if (line.trim() === "importers:") {
      insideImporters = true;
      continue;
    }

    if (!insideImporters) {
      continue;
    }

    if (/^\S/.test(line) && line.trim() !== "") {
      break;
    }

    const importerMatch = line.match(/^ {2}([^ ].*?):(?:\s*\{\})?\s*$/);
    if (importerMatch) {
      currentImporter = normalizeYamlScalar(importerMatch[1]);
      currentSection = undefined;
      currentPackageName = undefined;
      importers.set(currentImporter, {
        dependencies: new Map(),
        devDependencies: new Map(),
        optionalDependencies: new Map(),
        peerDependencies: new Map()
      });
      continue;
    }

    const sectionMatch = line.match(
      /^ {4}(dependencies|devDependencies|optionalDependencies|peerDependencies):\s*$/
    );
    if (sectionMatch && currentImporter) {
      currentSection = sectionMatch[1];
      currentPackageName = undefined;
      continue;
    }

    const packageMatch = line.match(/^ {6}(.+?):\s*$/);
    if (packageMatch && currentImporter && currentSection) {
      currentPackageName = normalizeYamlScalar(packageMatch[1]);
      continue;
    }

    const specifierMatch = line.match(/^ {8}specifier:\s*(.+?)\s*$/);
    if (specifierMatch && currentImporter && currentSection && currentPackageName) {
      const importer = importers.get(currentImporter);
      importer[currentSection].set(currentPackageName, normalizeYamlScalar(specifierMatch[1]));
    }
  }

  return importers;
}

function normalizeYamlScalar(value) {
  const trimmed = String(value).trim();

  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

function normalizePath(path) {
  return path.replaceAll("\\", "/");
}

function readLiveOutdatedPayload() {
  const injectedPnpmCommand = valueAfter("--pnpm-command");
  const pnpmCommand = injectedPnpmCommand ?? "pnpm";
  const pnpmArgs = [...valuesAfter("--pnpm-command-arg"), "outdated", "--format", "json"];

  try {
    const stdout =
      process.platform === "win32" && !injectedPnpmCommand
        ? execFileSync("cmd.exe", ["/d", "/s", "/c", pnpmCommand, ...pnpmArgs], {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "pipe"]
          })
        : execFileSync(pnpmCommand, pnpmArgs, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
    return stdout.trim() === "" ? {} : JSON.parse(stdout);
  } catch (error) {
    const stdout = typeof error?.stdout === "string" ? error.stdout : "";
    if (stdout.trim() !== "") {
      return JSON.parse(stdout);
    }
    throw error;
  }
}

function normalizeOutdatedPayload(payload) {
  if (Array.isArray(payload)) {
    return payload.map((entry) => ({
      current: entry.current,
      dependencyType: entry.dependencyType ?? entry.type ?? "unknown",
      latest: entry.latest,
      name: entry.name ?? entry.package,
      wanted: entry.wanted
    }));
  }

  return Object.entries(payload ?? {}).map(([name, entry]) => ({
    current: entry.current,
    dependencyType: entry.dependencyType ?? entry.type ?? "unknown",
    latest: entry.latest,
    name,
    wanted: entry.wanted
  }));
}

function classifyUpdateCandidate(candidate) {
  const current = parseSemver(candidate.current);
  const latest = parseSemver(candidate.latest ?? candidate.wanted);
  const updateType = classifySemverDelta(current, latest);
  const reviewProfile = reviewProfileFor(updateType);

  return {
    current: candidate.current ?? "unknown",
    dependencyType: candidate.dependencyType ?? "unknown",
    docsReviewTargets: docsReviewTargetsFor(candidate.name),
    latest: candidate.latest ?? candidate.wanted ?? "unknown",
    name: candidate.name,
    recommendedScripts: recommendedScriptsFor(candidate.name),
    requiredReview: reviewProfile.requiredReview,
    researchTasks: researchTasksFor(updateType),
    risk: reviewProfile.risk,
    updateType,
    wanted: candidate.wanted ?? candidate.latest ?? "unknown"
  };
}

function parseSemver(version) {
  const match = String(version ?? "").match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  if (!match) {
    return undefined;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  };
}

function classifySemverDelta(current, latest) {
  if (!current || !latest) {
    return "unknown";
  }
  if (latest.major > current.major) {
    return "major";
  }
  if (latest.major === current.major && latest.minor > current.minor) {
    return "minor";
  }
  if (
    latest.major === current.major &&
    latest.minor === current.minor &&
    latest.patch > current.patch
  ) {
    return "patch";
  }
  return "current";
}

function reviewProfileFor(updateType) {
  switch (updateType) {
    case "major":
      return {
        requiredReview: "Breaking-Change Review",
        risk: "breaking-review-required"
      };
    case "minor":
      return {
        requiredReview: "Documented Feature Review",
        risk: "documented-feature-review"
      };
    case "patch":
      return {
        requiredReview: "Targeted Regression Review",
        risk: "maintenance-review"
      };
    case "current":
      return {
        requiredReview: "No Update Review",
        risk: "current"
      };
    default:
      return {
        requiredReview: "Manual Version Review",
        risk: "unknown-version-shape"
      };
  }
}

function researchTasksFor(updateType) {
  switch (updateType) {
    case "major":
      return [
        "Read migration guide and release notes before changing the lockfile.",
        "Write red regression tests for removed APIs or changed behavior before updating.",
        "Run the full verification suite after the update."
      ];
    case "minor":
      return [
        "Identify new documented features and write a red experiment test before adoption.",
        "Keep new APIs out of production until the experiment proves value.",
        "Run focused behavior, typecheck, and governance lanes."
      ];
    case "patch":
      return [
        "Review release notes for security, bug-fix, and compatibility changes.",
        "Run targeted regression lanes and supply-chain checks."
      ];
    case "current":
      return ["No update action required."];
    default:
      return [
        "Manually inspect the package version format and release notes before changing dependencies."
      ];
  }
}

function recommendedScriptsFor(name) {
  const scripts = new Set(["pnpm typecheck", "pnpm lint", "pnpm test:governance"]);

  if (isUiPackage(name)) {
    ["pnpm test", "pnpm test:e2e", "pnpm test:visual-regression", "pnpm build"].forEach((script) =>
      scripts.add(script)
    );
  }

  if (isProviderOrContractPackage(name)) {
    ["pnpm test:providers", "pnpm test:contracts", "pnpm test:integration", "pnpm build"].forEach(
      (script) => scripts.add(script)
    );
  }

  if (isToolingOrSecurityPackage(name)) {
    ["pnpm analyze:knip", "pnpm security:osv"].forEach((script) => scripts.add(script));
  }

  if (name === "typescript" || name.startsWith("@types/")) {
    scripts.add("pnpm typecheck:diagnostics:all");
  }

  return [...scripts];
}

function isUiPackage(name) {
  return [
    "@playwright/test",
    "@tanstack/react-form",
    "@tanstack/react-pacer",
    "@tanstack/react-query",
    "@tanstack/react-virtual",
    "@testing-library/jest-dom",
    "@testing-library/react",
    "@vitejs/plugin-react",
    "jest-axe",
    "jsdom",
    "lucide-react",
    "react",
    "react-dom",
    "react-doctor",
    "vite"
  ].includes(name);
}

function isProviderOrContractPackage(name) {
  return [
    "@figma/plugin-typings",
    "effect",
    "gql.tada",
    "orval",
    "ts-pattern",
    "type-fest",
    "typeid-js",
    "valibot"
  ].includes(name);
}

function isToolingOrSecurityPackage(name) {
  return [
    "@eslint/compat",
    "@eslint/js",
    "@stryker-mutator/core",
    "@stryker-mutator/vitest-runner",
    "@vitest/coverage-v8",
    "@vitest/eslint-plugin",
    "dependency-cruiser",
    "eslint",
    "knip",
    "socket",
    "stryker",
    "typescript-eslint",
    "vitest"
  ].includes(name);
}

function docsReviewTargetsFor(name) {
  const explicitTargets = {
    "@figma/plugin-typings": ["https://developers.figma.com/docs/plugins/"],
    "@playwright/test": ["https://playwright.dev/docs/release-notes"],
    "@tanstack/react-form": ["https://tanstack.com/form/latest/docs/overview"],
    "@tanstack/react-pacer": ["https://tanstack.com/pacer/latest"],
    "@tanstack/react-query": ["https://tanstack.com/query/latest/docs/framework/react/overview"],
    "@tanstack/react-virtual": ["https://tanstack.com/virtual/latest/docs/introduction"],
    "@vitejs/plugin-react": ["https://vite.dev/guide/"],
    effect: ["https://effect.website/docs"],
    "gql.tada": ["https://gql-tada.0no.co/"],
    "lucide-react": ["https://lucide.dev/guide/packages/lucide-react"],
    orval: ["https://orval.dev/"],
    react: ["https://react.dev/blog"],
    "react-dom": ["https://react.dev/blog"],
    "react-doctor": ["https://www.react.doctor/"],
    "ts-pattern": ["https://github.com/gvergnaud/ts-pattern"],
    "type-fest": ["https://github.com/sindresorhus/type-fest"],
    "typeid-js": ["https://github.com/jetpack-io/typeid-js"],
    typescript: ["https://devblogs.microsoft.com/typescript/"],
    valibot: ["https://valibot.dev/"],
    vite: ["https://vite.dev/guide/"],
    vitest: ["https://vitest.dev/guide/"]
  };

  return explicitTargets[name] ?? [`https://www.npmjs.com/package/${encodeURIComponent(name)}`];
}

function formatMarkdownReport(audit) {
  const lines = [
    "# Dependency Update Audit",
    "",
    `Package: ${audit.packageName}`,
    `Mode: ${audit.mode}`,
    "",
    "## Summary",
    "",
    `- Total dependencies: ${audit.summary.totalDependencies}`,
    `- Exact pinned dependencies: ${audit.summary.exactPinnedDependencies}`,
    `- Update candidates: ${audit.summary.updateCandidates}`,
    `- Blocking findings: ${audit.hasBlockingFindings ? "yes" : "no"}`,
    "",
    "## Exact Pin Policy",
    ""
  ];

  if (audit.exactPinFindings.length === 0) {
    lines.push("All dependency specs are exact versions.", "");
  } else {
    lines.push("| Package | Specifier | Dependency Type | Reason |");
    lines.push("|---|---:|---|---|");
    audit.exactPinFindings.forEach((finding) => {
      lines.push(
        `| ${finding.name} | ${finding.specifier} | ${finding.dependencyType} | ${finding.reason} |`
      );
    });
    lines.push("");
  }

  lines.push("## Workspace Packages", "");
  lines.push("| Package | Manifest | Dependencies | Exact Pinned | Scripts |");
  lines.push("|---|---|---:|---:|---:|");
  audit.workspacePackages.forEach((workspacePackage) => {
    lines.push(
      `| ${workspacePackage.name} | ${workspacePackage.packagePath} | ${workspacePackage.totalDependencies} | ${workspacePackage.exactPinnedDependencies} | ${workspacePackage.scripts} |`
    );
  });
  lines.push("");

  lines.push("## Script Pin Policy", "");
  if (audit.scriptPinFindings.length === 0) {
    lines.push("All pnpm dlx tool specs are exact versions.", "");
  } else {
    lines.push("| Package | Script | Tool | Specifier | Reason |");
    lines.push("|---|---|---|---:|---|");
    audit.scriptPinFindings.forEach((finding) => {
      lines.push(
        `| ${finding.packagePath} | ${finding.script} | ${finding.packageName} | ${finding.specifier} | ${finding.reason} |`
      );
    });
    lines.push("");
  }

  lines.push("## Lockfile Provenance", "");
  lines.push(`Status: ${audit.lockfileProvenance.status}`);
  lines.push(`Path: ${audit.lockfileProvenance.path}`);
  lines.push(
    audit.lockfileProvenance.sha256
      ? `SHA-256: ${audit.lockfileProvenance.sha256}`
      : "SHA-256: pending"
  );
  lines.push("");
  if (audit.lockfileProvenance.findings.length === 0) {
    lines.push("pnpm-lock.yaml importers match the current workspace manifest dependency specifiers.", "");
  } else {
    lines.push("| Importer | Package | Dependency | Manifest Specifier | Lockfile Specifier | Reason |");
    lines.push("|---|---|---|---:|---:|---|");
    audit.lockfileProvenance.findings.forEach((finding) => {
      lines.push(
        `| ${finding.importer ?? "workspace"} | ${finding.packagePath ?? finding.path ?? "unknown"} | ${finding.dependency ?? "n/a"} | ${finding.manifestSpecifier ?? "n/a"} | ${finding.lockfileSpecifier ?? "n/a"} | ${finding.reason} |`
      );
    });
    lines.push("");
  }

  lines.push("## Update Candidates", "");
  if (audit.updateCandidates.length === 0) {
    lines.push("No update candidates were supplied or discovered.", "");
  } else {
    lines.push("| Package | Current | Latest | Change | Risk | Review |");
    lines.push("|---|---:|---:|---|---|---|");
    audit.updateCandidates.forEach((candidate) => {
      lines.push(
        `| ${candidate.name} | ${candidate.current} | ${candidate.latest} | ${candidate.updateType} | ${candidate.risk} | ${candidate.requiredReview} |`
      );
    });
    lines.push("");
  }

  lines.push(
    "## Breaking-Change Review",
    "",
    "Major updates require migration-guide review, red regression tests for changed behavior, and full verification before the lockfile change is accepted.",
    "",
    "## Documented Feature Review",
    "",
    "Minor updates require release-note review for useful new APIs. Adopt new features only after a small red experiment test proves value for FigOps.",
    "",
    "## TDD Adoption Decision",
    "",
    "Do not upgrade just because a version exists. Convert each change into either a tested migration, a tested feature experiment, or a deferred note with rationale.",
    ""
  );

  return `${lines.join("\n")}\n`;
}
