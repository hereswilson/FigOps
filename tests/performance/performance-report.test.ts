import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatPerformanceReport,
  rankPerformanceEntries,
  writePerformanceReport,
  type PerformanceReportEntry
} from "./performanceReport";

const entry = (
  name: string,
  p95Ms: number,
  p99Ms: number,
  maxMs: number
): PerformanceReportEntry => ({
  name,
  layer: "Workflow",
  kind: "diagnostic",
  budget: { p50Ms: 10, p95Ms: 20, p99Ms: 40 },
  metrics: {
    sampleCount: 10,
    p50Ms: 1,
    p95Ms,
    p99Ms,
    maxMs
  }
});

describe("performance reports", () => {
  it("ranks entries by p99, then p95, then p50, then max latency", () => {
    expect(
      rankPerformanceEntries([
        entry("medium-tail", 6, 20, 21),
        entry("highest-tail", 4, 35, 36),
        entry("same-tail-higher-p95", 12, 20, 22)
      ]).map((item) => item.name)
    ).toEqual(["highest-tail", "same-tail-higher-p95", "medium-tail"]);
  });

  it("formats a ranked report that can guide bottleneck work", () => {
    expect(formatPerformanceReport([entry("Task panel read model", 6.25, 9.5, 10)])).toContain(
      "Task panel read model | Workflow | diagnostic | 10 | 1 | 6.25 | 9.5 | 10 | 10 | 20 | 40"
    );
  });

  it("surfaces missing-budget gaps before already-green entries", () => {
    const missingBudget: PerformanceReportEntry = {
      ...entry("Missing setup wizard budget", 3, 60, 70),
      budget: undefined,
      notes: "Add an explicit p50/p95/p99 budget before release."
    };

    const ranked = rankPerformanceEntries([
      entry("Within task budget", 5, 8, 9),
      missingBudget,
      entry("Over visual QA budget", 45, 70, 80)
    ]);

    expect(ranked.map((item) => item.name)).toEqual([
      "Over visual QA budget",
      "Missing setup wizard budget",
      "Within task budget"
    ]);
    const report = formatPerformanceReport(ranked);

    expect(report).toContain(
      "Missing setup wizard budget | Workflow | diagnostic | 10 | 1 | 3 | 60 | 70 |  |  |  | unbudgeted | 75 | high:missing-budget"
    );
    expect(report).toContain("Add an explicit p50/p95/p99 budget before release.");
  });

  it("ranks automatic bottleneck signals ahead of plain tail latency", () => {
    const quadraticScale: PerformanceReportEntry = {
      ...entry("Component matcher scaling probe", 3, 6, 7),
      bottleneckSignals: [
        {
          code: "quadratic-plus-growth",
          severity: "critical",
          message: "p95 grew 17x while input grew 4x."
        }
      ]
    };
    const fullListRender: PerformanceReportEntry = {
      ...entry("Search result list render probe", 4, 8, 9),
      bottleneckSignals: [
        {
          code: "full-list-render",
          severity: "high",
          message: "Rendered 480 of 500 list items."
        }
      ]
    };

    const ranked = rankPerformanceEntries([
      entry("Plain high tail", 10, 39, 40),
      fullListRender,
      quadraticScale
    ]);

    expect(ranked.map((item) => item.name)).toEqual([
      "Component matcher scaling probe",
      "Search result list render probe",
      "Plain high tail"
    ]);
    expect(formatPerformanceReport(ranked)).toContain(
      "Component matcher scaling probe | Workflow | diagnostic | 10 | 1 | 3 | 6 | 7 | 10 | 20 | 40 | within-budget | 100 | critical:quadratic-plus-growth - p95 grew 17x while input grew 4x."
    );
  });

  it("derives bottleneck signals from scaling, render, and sample stabilization evidence", () => {
    const report = formatPerformanceReport([
      {
        ...entry("Nested diff regression probe", 4, 9, 10),
        metrics: { sampleCount: 8, p50Ms: 1, p95Ms: 4, p99Ms: 9, maxMs: 10 },
        analysis: {
          scaling: {
            baselineInputSize: 100,
            targetInputSize: 400,
            baselineP95Ms: 1,
            targetP95Ms: 17
          },
          rendering: {
            totalItems: 500,
            renderedItems: 480,
            budgetedRenderedItems: 40
          }
        }
      }
    ]);

    expect(report).toContain("critical:quadratic-plus-growth");
    expect(report).toContain("high:full-list-render");
    expect(report).toContain("medium:low-sample-tail");
  });

  it("writes JSON and Markdown reports", () => {
    const directory = mkdtempSync(join(tmpdir(), "figops-performance-"));

    writePerformanceReport([entry("Generate snippet", 5, 7, 8)], {
      directory,
      basename: "test-report"
    });

    expect(readFileSync(join(directory, "test-report.md"), "utf8")).toContain("Generate snippet");
    expect(JSON.parse(readFileSync(join(directory, "test-report.json"), "utf8"))).toMatchObject({
      entries: [{ name: "Generate snippet", metrics: { p99Ms: 7 } }]
    });
  });
});
