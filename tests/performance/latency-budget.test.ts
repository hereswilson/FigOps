import { describe, expect, it } from "vitest";
import { expectTailLatencyWithinBudget } from "./latencyBudget";

describe("latency budgets", () => {
  it("enforces p50, p95, and p99 budgets independently", () => {
    const metrics = {
      sampleCount: 20,
      p50Ms: 11,
      p95Ms: 12,
      p99Ms: 13,
      maxMs: 14
    };

    expect(() =>
      expectTailLatencyWithinBudget(metrics, { p50Ms: 10, p95Ms: 20, p99Ms: 30 })
    ).toThrow();
  });
});
