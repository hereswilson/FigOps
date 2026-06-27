export type PerformanceCoverageScope =
  | "smallest-units"
  | "domain-core"
  | "application"
  | "infrastructure-provider"
  | "ui"
  | "backend"
  | "system"
  | "workflow"
  | "end-to-end"
  | "reporting";

export interface PerformanceCoverageManifestEntry {
  readonly scope: PerformanceCoverageScope;
  readonly description: string;
  readonly hotPaths: readonly string[];
  readonly evidence: readonly string[];
}

export const performanceCoverageManifest = [
  {
    scope: "smallest-units",
    description: "Small deterministic helper and value-path measurements.",
    hotPaths: ["percentile math", "tail-latency sampling", "report row formatting"],
    evidence: [
      "tests/performance/latencyBudget.ts",
      "tests/performance/performance-report.test.ts"
    ]
  },
  {
    scope: "domain-core",
    description: "Pure Domain and Core logic that should scale with fixture size.",
    hotPaths: ["visual diffing", "rich-text sanitization", "snapshot extraction", "codegen mapping"],
    evidence: [
      "tests/performance/domain-core-performance.test.ts",
      "tests/performance/layer-performance.test.ts",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  {
    scope: "application",
    description: "Use-case orchestration, mediator fan-out, and bounded-call behavior.",
    hotPaths: ["codegen orchestration", "task-handler merging", "N+1 provider-call guards"],
    evidence: [
      "tests/performance/layer-performance.test.ts",
      "tests/performance/workflow-performance.test.ts"
    ]
  },
  {
    scope: "infrastructure-provider",
    description: "Provider, cache, transport, persistence, and generated-contract boundaries.",
    hotPaths: ["cache hit/miss", "provider pagination", "transport decoding", "clientStorage serialization"],
    evidence: [
      "tests/performance/infrastructure-provider-performance.test.ts",
      "tests/performance/layer-performance.test.ts",
      "tests/performance/effect-transport-performance.test.ts",
      "tests/performance/hot-path-performance.test.tsx"
    ]
  },
  {
    scope: "ui",
    description: "Designer-facing panel responsiveness and large rendered state behavior.",
    hotPaths: ["rich acceptance criteria", "large lists", "visual QA overlay", "query invalidation"],
    evidence: [
      "tests/performance/ui-performance.test.tsx",
      "tests/performance/hot-path-performance.test.tsx",
      "tests/ui/visual-state-regression.test.tsx"
    ]
  },
  {
    scope: "backend",
    description: "Worker-compatible API route and backend boundary measurements.",
    hotPaths: ["router dispatch", "payload caps", "rate-limit path", "backend contract routing"],
    evidence: [
      "tests/performance/backend-performance.test.ts",
      "tests/performance/infrastructure-provider-performance.test.ts",
      "tests/integration/plugin-backend-api.integration.test.ts"
    ]
  },
  {
    scope: "system",
    description: "Synthetic local load, spike, stress, and recovery-style patterns across API seams.",
    hotPaths: [
      "load burst routing",
      "oversized payload spike rejection",
      "queued work recovery polling"
    ],
    evidence: [
      "tests/performance/system-load-patterns.test.ts",
      "tests/performance/backend-performance.test.ts",
      "tests/api/backend-production-hardening.test.ts"
    ]
  },
  {
    scope: "workflow",
    description: "User-visible plugin workflow measurements.",
    hotPaths: ["plugin boot", "task read-model merge", "codegen generation", "visual QA comparison"],
    evidence: [
      "tests/performance/workflow-performance.test.ts",
      "tests/performance/e2e-workflow-performance.test.ts"
    ]
  },
  {
    scope: "end-to-end",
    description: "Browser and workflow-level verification for user-facing paths.",
    hotPaths: ["plugin UI shell", "settings-to-task flow", "codegen flow", "visual QA flow"],
    evidence: [
      "tests/e2e/plugin-ui.e2e.ts",
      "tests/performance/workflow-performance.test.ts",
      "tests/performance/e2e-workflow-performance.test.ts"
    ]
  },
  {
    scope: "reporting",
    description: "Ranked reports that turn measurements into bottleneck decisions.",
    hotPaths: [
      "p50 reporting",
      "p95 ranking",
      "p99 ranking",
      "budget status",
      "quadratic-plus-growth signals",
      "full-list-render signals"
    ],
    evidence: [
      "tests/performance/performanceReport.ts",
      "tests/performance/e2e-workflow-performance.test.ts",
      "tests/performance/performance-report.test.ts"
    ]
  }
] as const satisfies readonly PerformanceCoverageManifestEntry[];
