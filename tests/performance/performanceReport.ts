import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TailLatencyBudget, TailLatencyMetrics } from "./latencyBudget";

export interface PerformanceReportEntry {
  readonly name: string;
  readonly layer: string;
  readonly kind: "budget" | "diagnostic";
  readonly metrics: TailLatencyMetrics;
  readonly budget?: TailLatencyBudget;
  readonly status?: PerformanceBudgetStatus;
  readonly bottleneckScore?: number;
  readonly bottleneckSignals?: readonly PerformanceBottleneckSignal[];
  readonly analysis?: PerformanceReportAnalysis;
  readonly notes?: string;
}

export interface PerformanceReportInput {
  readonly name: string;
  readonly layer: string;
  readonly kind: "budget" | "diagnostic";
  readonly metrics: TailLatencyMetrics;
  readonly budget?: TailLatencyBudget;
  readonly bottleneckSignals?: readonly PerformanceBottleneckSignal[];
  readonly analysis?: PerformanceReportAnalysis;
  readonly notes?: string;
}

export interface PerformanceReportWriteOptions {
  readonly directory: string;
  readonly basename?: string;
}

export type PerformanceBudgetStatus = "within-budget" | "over-budget" | "unbudgeted";

export type PerformanceBottleneckSeverity = "critical" | "high" | "medium" | "low";

export type PerformanceBottleneckSignalCode =
  | "over-budget-tail"
  | "missing-budget"
  | "quadratic-plus-growth"
  | "full-list-render"
  | "low-sample-tail";

export interface PerformanceBottleneckSignal {
  readonly code: PerformanceBottleneckSignalCode;
  readonly severity: PerformanceBottleneckSeverity;
  readonly message: string;
}

export interface PerformanceReportAnalysis {
  readonly minimumSamples?: number;
  readonly scaling?: PerformanceScalingEvidence;
  readonly rendering?: PerformanceRenderingEvidence;
}

export interface PerformanceScalingEvidence {
  readonly baselineInputSize: number;
  readonly targetInputSize: number;
  readonly baselineP95Ms: number;
  readonly targetP95Ms: number;
}

export interface PerformanceRenderingEvidence {
  readonly totalItems: number;
  readonly renderedItems: number;
  readonly budgetedRenderedItems?: number;
}

type PerformanceBottleneckSignalSource = Pick<
  PerformanceReportEntry,
  "analysis" | "budget" | "metrics" | "status"
>;

export const recordPerformanceEntry = (
  input: PerformanceReportInput
): PerformanceReportEntry => normalizeEntry(input);

export const rankPerformanceEntries = (
  entries: readonly PerformanceReportEntry[]
): PerformanceReportEntry[] =>
  entries.map(normalizeEntry).sort((left, right) => {
    const statusDelta = statusRank(right.status) - statusRank(left.status);
    if (statusDelta !== 0) {
      return statusDelta;
    }

    return (
      right.bottleneckScore - left.bottleneckScore ||
      right.metrics.p99Ms - left.metrics.p99Ms ||
      right.metrics.p95Ms - left.metrics.p95Ms ||
      right.metrics.p50Ms - left.metrics.p50Ms ||
      right.metrics.maxMs - left.metrics.maxMs ||
      left.name.localeCompare(right.name)
    );
  });

export const formatPerformanceReport = (
  entries: readonly PerformanceReportEntry[]
): string => {
  const rankedEntries = rankPerformanceEntries(entries);
  return [
    "# FigOps Performance Diagnostics",
    "",
    "| Scenario | Layer | Kind | Samples | p50 ms | p95 ms | p99 ms | Max ms | Budget p50 ms | Budget p95 ms | Budget p99 ms | Status | Bottleneck score | Signals | Notes |",
    "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- | --- |",
    ...rankedEntries.map(formatEntryRow),
    ""
  ].join("\n");
};

export const writePerformanceReport = (
  entries: readonly PerformanceReportEntry[],
  options: PerformanceReportWriteOptions
) => {
  const basename = options.basename ?? "latest";
  const rankedEntries = rankPerformanceEntries(entries);
  const markdown = formatPerformanceReport(rankedEntries);
  const json = JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      entries: rankedEntries
    },
    null,
    2
  );

  mkdirSync(options.directory, { recursive: true });
  const markdownPath = join(options.directory, `${basename}.md`);
  const jsonPath = join(options.directory, `${basename}.json`);
  writeFileSync(markdownPath, markdown);
  writeFileSync(jsonPath, json);

  return { markdownPath, jsonPath };
};

export const derivePerformanceBottleneckSignals = (
  entry: PerformanceBottleneckSignalSource
): readonly PerformanceBottleneckSignal[] => {
  const status = entry.status ?? getBudgetStatus(entry.metrics, entry.budget);
  const signals: PerformanceBottleneckSignal[] = [];

  if (status === "over-budget") {
    signals.push({
      code: "over-budget-tail",
      severity: "critical",
      message: "p50, p95, or p99 exceeded the explicit budget."
    });
  }

  if (status === "unbudgeted") {
    signals.push({
      code: "missing-budget",
      severity: "high",
      message: "No explicit p50/p95/p99 budget is set for this scenario."
    });
  }

  const scalingSignal = getScalingSignal(entry.analysis?.scaling);
  if (scalingSignal) {
    signals.push(scalingSignal);
  }

  const listBottleneckSignal = getListDisplaySignal(entry.analysis?.rendering);
  if (listBottleneckSignal) {
    signals.push(listBottleneckSignal);
  }

  const minimumSamples = entry.analysis?.minimumSamples ?? 20;
  if (entry.metrics.sampleCount < minimumSamples) {
    signals.push({
      code: "low-sample-tail",
      severity: "medium",
      message: `Only ${entry.metrics.sampleCount} samples; collect at least ${minimumSamples} for stable p50/p95/p99 evidence.`
    });
  }

  return signals;
};

const getBudgetStatus = (
  metrics: TailLatencyMetrics,
  budget: TailLatencyBudget | undefined
): PerformanceBudgetStatus => {
  if (!budget) {
    return "unbudgeted";
  }

  return metrics.p50Ms <= budget.p50Ms &&
    metrics.p95Ms <= budget.p95Ms &&
    metrics.p99Ms <= budget.p99Ms
    ? "within-budget"
    : "over-budget";
};

const statusRank = (status: PerformanceBudgetStatus): number => {
  if (status === "over-budget") {
    return 3;
  }

  if (status === "unbudgeted") {
    return 2;
  }

  if (status === "within-budget") {
    return 1;
  }

  return 0;
};

const formatEntryRow = (entry: PerformanceReportEntry): string => {
  const normalized = normalizeEntry(entry);

  return `| ${[
    normalized.name,
    normalized.layer,
    normalized.kind,
    normalized.metrics.sampleCount,
    normalized.metrics.p50Ms,
    normalized.metrics.p95Ms,
    normalized.metrics.p99Ms,
    normalized.metrics.maxMs,
    normalized.budget?.p50Ms ?? "",
    normalized.budget?.p95Ms ?? "",
    normalized.budget?.p99Ms ?? "",
    normalized.status,
    normalized.bottleneckScore,
    formatSignals(normalized.bottleneckSignals),
    normalized.notes ?? ""
  ].map(formatCell).join(" | ")} |`;
};

const normalizeEntry = (entry: PerformanceReportEntry): PerformanceReportEntry & {
  readonly status: PerformanceBudgetStatus;
  readonly bottleneckScore: number;
  readonly bottleneckSignals: readonly PerformanceBottleneckSignal[];
} => {
  const status = entry.status ?? getBudgetStatus(entry.metrics, entry.budget);
  const bottleneckSignals = dedupeSignals([
    ...(entry.bottleneckSignals ?? []),
    ...derivePerformanceBottleneckSignals({ ...entry, status })
  ]);

  return {
    ...entry,
    status,
    bottleneckSignals,
    bottleneckScore: entry.bottleneckScore ?? getBottleneckScore(bottleneckSignals)
  };
};

const getScalingSignal = (
  scaling: PerformanceScalingEvidence | undefined
): PerformanceBottleneckSignal | undefined => {
  if (
    !scaling ||
    scaling.baselineInputSize <= 0 ||
    scaling.targetInputSize <= scaling.baselineInputSize ||
    scaling.baselineP95Ms <= 0 ||
    scaling.targetP95Ms <= 0
  ) {
    return undefined;
  }

  const inputGrowthRatio = scaling.targetInputSize / scaling.baselineInputSize;
  const latencyGrowthRatio = scaling.targetP95Ms / scaling.baselineP95Ms;
  const quadraticGrowthRatio = inputGrowthRatio ** 2;

  if (latencyGrowthRatio < quadraticGrowthRatio) {
    return undefined;
  }

  return {
    code: "quadratic-plus-growth",
    severity: "critical",
    message: `p95 grew ${formatRatio(latencyGrowthRatio)}x while input grew ${formatRatio(inputGrowthRatio)}x.`
  };
};

const getListDisplaySignal = (
  rendering: PerformanceRenderingEvidence | undefined
): PerformanceBottleneckSignal | undefined => {
  if (!rendering || rendering.totalItems <= 0 || rendering.renderedItems <= 0) {
    return undefined;
  }

  const renderedShare = rendering.renderedItems / rendering.totalItems;
  const exceedsExplicitBudget =
    rendering.budgetedRenderedItems !== undefined &&
    rendering.renderedItems > rendering.budgetedRenderedItems;

  if (renderedShare < 0.8 && !exceedsExplicitBudget) {
    return undefined;
  }

  const budgetNote =
    rendering.budgetedRenderedItems === undefined
      ? ""
      : ` Budgeted rendered items: ${rendering.budgetedRenderedItems}.`;

  return {
    code: "full-list-render",
    severity: "high",
    message: `Rendered ${rendering.renderedItems} of ${rendering.totalItems} list items.${budgetNote}`
  };
};

const getBottleneckScore = (signals: readonly PerformanceBottleneckSignal[]): number =>
  Math.max(0, ...signals.map((signal) => severityScore(signal.severity)));

const severityScore = (severity: PerformanceBottleneckSeverity): number => {
  if (severity === "critical") {
    return 100;
  }

  if (severity === "high") {
    return 75;
  }

  if (severity === "medium") {
    return 40;
  }

  return 10;
};

const dedupeSignals = (
  signals: readonly PerformanceBottleneckSignal[]
): readonly PerformanceBottleneckSignal[] => {
  const seen = new Set<PerformanceBottleneckSignalCode>();
  return signals.filter((signal) => {
    if (seen.has(signal.code)) {
      return false;
    }

    seen.add(signal.code);
    return true;
  });
};

const formatSignals = (signals: readonly PerformanceBottleneckSignal[]): string =>
  signals
    .map((signal) => `${signal.severity}:${signal.code} - ${signal.message}`)
    .join("; ");

const formatRatio = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
};

const formatCell = (value: string | number): string => String(value).replaceAll("|", "\\|");
