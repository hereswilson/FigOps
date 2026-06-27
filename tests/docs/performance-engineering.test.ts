import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const runbook = () => readFileSync("docs/performance-engineering.md", "utf8");

describe("performance engineering runbook", () => {
  it("keeps runtime performance measurement and improvement guidance actionable", () => {
    const doc = runbook();

    [
      "# Performance Engineering",
      "pnpm test:performance",
      "pnpm performance:evidence",
      "reports/performance-evidence.md",
      "stale performance report evidence",
      "newest source input",
      "--source-root",
      "p50",
      "p95",
      "p99",
      "max",
      "plugin boot",
      "settings load",
      "task read/merge",
      "provider diagnostics",
      "codegen",
      "visual QA comparison",
      "outbox replay",
      "backend API routes",
      "Domain",
      "Application",
      "Infrastructure",
      "UI",
      "Backend",
      "top-down",
      "bottom-up",
      "differential",
      "N+1",
      "stale-while-revalidate",
      "virtualize",
      "React Profiler",
      "Chrome DevTools",
      "Playwright traces",
      "Node `perf_hooks`",
      "https://web.dev/rail/",
      "https://web.dev/articles/vitals",
      "https://react.dev/reference/react/Profiler",
      "https://nodejs.org/api/perf_hooks.html"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
