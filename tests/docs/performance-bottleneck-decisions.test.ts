import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const docPath = "docs/performance-bottleneck-decisions.md";

const requiredWorkflows = [
  "Plugin boot and settings load",
  "Provider diagnostics",
  "Task read and source-control merge",
  "Codegen and handoff package",
  "Visual QA comparison",
  "Outbox replay and pending sync",
  "Backend API routes",
  "Large-list UI rendering",
  "TypeScript diagnostics"
] as const;

describe("performance bottleneck decisions", () => {
  it("keeps a source-backed performance decision ledger", () => {
    expect(existsSync(join(workspaceRoot, ...docPath.split("/")))).toBe(true);

    const doc = readWorkspaceFile(docPath);

    [
      "Performance Bottleneck Decisions",
      "Source Basis",
      "docs/performance-engineering.md",
      "docs/testing-governance.md",
      "tests/performance/performanceReport.ts",
      "tests/performance/performanceCoverageManifest.ts",
      "https://web.dev/rail/",
      "https://web.dev/articles/vitals",
      "https://react.dev/reference/react/Profiler",
      "https://nodejs.org/api/perf_hooks.html"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("maps user-visible workflows to p50/p95/p99 evidence and decisions", () => {
    const doc = readWorkspaceFile(docPath);

    requiredWorkflows.forEach((workflow) => {
      const block = sectionBlock(doc, workflow);

      expect(block, `${workflow} section should exist`).not.toBe("");
      ["p50", "p95", "p99", "Current signal", "Decision", "Next TDD action"].forEach(
        (term) => {
          expect(block, `${workflow} should include ${term}`).toContain(term);
        }
      );
    });
  });

  it("keeps bottleneck actions tied to verification lanes and report signals", () => {
    const doc = readWorkspaceFile(docPath);

    [
      "quadratic-plus-growth",
      "full-list-render",
      "low-sample-tail",
      "missing-budget",
      "over-budget-tail",
      "pnpm test:performance",
      "pnpm test:e2e",
      "pnpm test:integration",
      "pnpm typecheck:diagnostics",
      "pnpm performance:evidence",
      "reports/performance-evidence.md",
      "Performance report provenance",
      "do not raise budgets without a decision"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records generated handoff redaction as a measured codegen hot path", () => {
    const doc = readWorkspaceFile(docPath);
    const block = sectionBlock(doc, "Codegen and handoff package");

    [
      "generated artifact redaction",
      "tests/code-generation/code-generation.test.ts",
      "Large selection snippet generation",
      "p50/p95/p99"
    ].forEach((term) => {
      expect(block).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const sectionBlock = (doc: string, heading: string): string => {
  const pattern = new RegExp(`^## ${escapeRegExp(heading)}\\s*$`, "m");
  const match = pattern.exec(doc);
  if (!match) return "";

  const start = match.index;
  const rest = doc.slice(start + match[0].length);
  const next = /\n## /.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
};

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
