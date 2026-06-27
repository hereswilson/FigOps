import { expect } from "vitest";

export interface TailLatencyMetrics {
  readonly sampleCount: number;
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly maxMs: number;
}

export interface TailLatencyBudget {
  readonly p50Ms: number;
  readonly p95Ms: number;
  readonly p99Ms: number;
}

export const percentile = (samples: readonly number[], percentileRank: number): number => {
  if (samples.length === 0) {
    throw new Error("Cannot calculate a percentile without samples.");
  }

  const sorted = [...samples].sort((left, right) => left - right);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((percentileRank / 100) * sorted.length) - 1)
  );
  return roundMs(sorted[index]);
};

export const measureTailLatency = async (
  operation: () => void | Promise<void>,
  options: { readonly samples?: number; readonly warmup?: number } = {}
): Promise<TailLatencyMetrics> => {
  const samples = options.samples ?? 40;
  const warmup = options.warmup ?? 5;

  for (let index = 0; index < warmup; index += 1) {
    await operation();
  }

  const durations: number[] = [];
  for (let index = 0; index < samples; index += 1) {
    const startedAt = performance.now();
    await operation();
    durations.push(performance.now() - startedAt);
  }

  return {
    sampleCount: durations.length,
    p50Ms: percentile(durations, 50),
    p95Ms: percentile(durations, 95),
    p99Ms: percentile(durations, 99),
    maxMs: roundMs(Math.max(...durations))
  };
};

export const expectTailLatencyWithinBudget = (
  metrics: TailLatencyMetrics,
  budget: TailLatencyBudget
) => {
  expect(metrics.p50Ms).toBeLessThanOrEqual(budget.p50Ms);
  expect(metrics.p95Ms).toBeLessThanOrEqual(budget.p95Ms);
  expect(metrics.p99Ms).toBeLessThanOrEqual(budget.p99Ms);
};

const roundMs = (value: number): number => Math.round(value * 1000) / 1000;
