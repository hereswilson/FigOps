#!/usr/bin/env node
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);

const hasFlag = (flag) => args.includes(flag);
const valuesAfter = (flag) => {
  const index = args.indexOf(flag);
  if (index === -1) {
    return [];
  }

  const values = [];
  for (let i = index + 1; i < args.length && !args[i].startsWith("--"); i += 1) {
    values.push(args[i]);
  }
  return values;
};

const changedFiles = () => {
  const commands = [
    ["git", ["diff", "--name-only"]],
    ["git", ["diff", "--name-only", "--cached"]],
    ["git", ["ls-files", "--others", "--exclude-standard"]]
  ];
  return Array.from(
    new Set(
      commands.flatMap(([command, commandArgs]) => {
        try {
          return execFileSync(command, commandArgs, { encoding: "utf8" })
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
        } catch {
          return [];
        }
      })
    )
  ).sort();
};

export const selectTestLanes = (files) => {
  const lanes = new Set();
  const scripts = new Map();

  const addScript = (script, file) => {
    const existing = scripts.get(script) ?? [];
    existing.push(file);
    scripts.set(script, existing);
  };

  files.forEach((file) => {
    if (file.startsWith("src/") || /^packages\/[^/]+\/src\//.test(file)) {
      lanes.add("behavior");
      addScript("test", file);
    }

    if (
      file.startsWith("apps/api/") ||
      file.startsWith("packages/contracts/") ||
      file.startsWith("src/app/backend/") ||
      file.startsWith("tests/api/") ||
      file.startsWith("tests/contracts/") ||
      file.includes("plugin-backend-api.integration.test.ts") ||
      file.includes("backend-performance.test.ts")
    ) {
      lanes.add("backend");
      addScript("test:backend", file);
    }

    if (
      file === "AGENTS.md" ||
      file.startsWith("docs/") ||
      file.startsWith("tests/meta/") ||
      file.startsWith("tests/docs/")
    ) {
      lanes.add("governance");
      addScript("test:governance", file);
    }

    if (file.includes("/Domain/") || file.includes("src/core/text/")) {
      lanes.add("domain");
      addScript("test", file);
    }

    if (/PublicAPI|Port|Ports|Dto|DTO|Contract|packages\/contracts/.test(file)) {
      lanes.add("contract");
      addScript("test:governance", file);
    }

    if (file.includes("/Application/") || /Handler|UseCase|ReadModel/.test(file)) {
      lanes.add("application");
      addScript("test", file);
    }

    if (file.includes("/Infrastructure/") || /Adapter|Provider|Repository|Registry|Http|GraphQl/.test(file)) {
      lanes.add("integration");
      addScript("test:integration", file);
    }

    if (
      file.startsWith("tests/provider-adapters/") ||
      file.startsWith("tests/provider-contracts/") ||
      file.startsWith("tests/platform/") ||
      file.startsWith("src/core/platform/") ||
      /src\/modules\/[^/]+\/Infrastructure\/.*(?:Adapter|Provider|Registry|GraphQl|GraphQL)/.test(
        file
      )
    ) {
      lanes.add("providers");
      addScript("test:providers", file);
    }

    if (file.endsWith(".tsx") || file.includes("/UI/") || file.includes("src/app/Workflow")) {
      lanes.add("ui");
      addScript("test", file);
      addScript("test:runtime", file);
    }

    if (/Figma|Plugin|plugin|Bridge|manifest\.json|figma/.test(file)) {
      lanes.add("runtime");
      addScript("test:runtime", file);
    }

    if (/security|sanitize|Trusted|Auth|Credential|Permission|OWASP/i.test(file)) {
      lanes.add("security");
      addScript("test:governance", file);
    }

    if (/performance|VisualDiff|DesignAst|ImplementationAst|Compiler|Parser|Cache|Stale/i.test(file)) {
      lanes.add("performance");
      addScript("test:performance", file);
    }

    if (/package\.json|pnpm|vite|playwright|eslint|stryker|orval|scripts\//.test(file)) {
      lanes.add("tooling");
      addScript("test:governance", file);
    }
  });

  if (files.length === 0) {
    addScript("test:governance", "no changed files detected");
  }

  return {
    files,
    lanes: Array.from(lanes).sort(),
    scripts: Array.from(scripts.keys()).sort(),
    reasons: Object.fromEntries(
      Array.from(scripts.entries()).map(([script, paths]) => [script, Array.from(new Set(paths)).sort()])
    )
  };
};

const files = hasFlag("--files") ? valuesAfter("--files") : hasFlag("--changed") ? changedFiles() : [];
const result = selectTestLanes(files);

if (hasFlag("--json")) {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
} else {
  process.stdout.write(`Changed files: ${result.files.length}\n`);
  process.stdout.write(`Lanes: ${result.lanes.join(", ") || "none"}\n`);
  process.stdout.write(`Scripts: ${result.scripts.join(", ") || "test:governance"}\n`);
  Object.entries(result.reasons).forEach(([script, paths]) => {
    process.stdout.write(`- ${script}: ${paths.join(", ")}\n`);
  });
}
