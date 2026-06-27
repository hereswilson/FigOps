import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { performanceCoverageManifest } from "../performance/performanceCoverageManifest";

const workspaceRoot = process.cwd();

const expectedPerformanceScopes = [
  "smallest-units",
  "domain-core",
  "application",
  "infrastructure-provider",
  "ui",
  "backend",
  "system",
  "workflow",
  "end-to-end",
  "reporting"
] as const;

describe("performance coverage governance", () => {
  it("maps runtime performance coverage from smallest units through end-to-end workflows", () => {
    expect(performanceCoverageManifest.map((entry) => entry.scope).sort()).toEqual([
      ...expectedPerformanceScopes
    ].sort());

    performanceCoverageManifest.forEach((entry) => {
      expect(entry.description.trim(), `${entry.scope} description`).not.toEqual("");
      expect(entry.evidence.length, `${entry.scope} evidence`).toBeGreaterThan(0);
      expect(entry.hotPaths.length, `${entry.scope} hot paths`).toBeGreaterThan(0);

      entry.evidence.forEach((evidencePath) => {
        expect(pathExists(evidencePath), `${entry.scope} missing ${evidencePath}`).toBe(true);
      });
    });
  });

  it("keeps performance reports and runbooks aligned with the coverage manifest", () => {
    const runbook = readWorkspaceFile("docs/performance-engineering.md");
    const testingGovernance = readWorkspaceFile("docs/testing-governance.md");
    const performanceReport = readWorkspaceFile("tests/performance/performanceReport.ts");

    expectedPerformanceScopes.forEach((scope) => {
      expect(runbook, `${scope} missing from runbook`).toContain(scope);
    });

    [
      "performanceCoverageManifest",
      "p50",
      "p95",
      "p99",
      "max",
      "smallest-units",
      "end-to-end"
    ].forEach((term) => {
      expect(testingGovernance).toContain(term);
    });

    [
      "derivePerformanceBottleneckSignals",
      "quadratic-plus-growth",
      "full-list-render",
      "low-sample-tail",
      "Bottleneck score"
    ].forEach((term) => {
      expect(performanceReport, `${term} missing from report harness`).toContain(term);
      expect(runbook, `${term} missing from runbook`).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const pathExists = (path: string): boolean => existsSync(join(workspaceRoot, ...path.split("/")));
