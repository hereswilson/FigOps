import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

type BackendEffectCapability =
  | "effect-opentelemetry"
  | "effect-platform-runtime"
  | "effect-sql-persistence"
  | "effect-durable-workflows"
  | "effect-cache-and-batching"
  | "effect-secret-config";

interface BackendEffectRolloutSpec {
  readonly capability: BackendEffectCapability;
  readonly packages: readonly string[];
  readonly backendTrigger: string;
  readonly backendPorts: readonly string[];
  readonly requiredFixtureCases: readonly string[];
}

const backendEffectRolloutSpecs: readonly BackendEffectRolloutSpec[] = [
  {
    capability: "effect-opentelemetry",
    packages: ["@effect/opentelemetry"],
    backendTrigger: "enterprise telemetry, traces, metrics, and provider p50/p95/p99 reporting",
    backendPorts: ["ProviderTelemetrySink", "TraceExporter", "MetricReporter"],
    requiredFixtureCases: [
      "provider-latency-span",
      "provider-error-span",
      "tenant-correlation-id",
      "redacted-attributes",
      "p95-p99-export"
    ]
  },
  {
    capability: "effect-platform-runtime",
    packages: ["@effect/platform"],
    backendTrigger: "shared runtime abstractions across plugin, backend, workers, and tests",
    backendPorts: ["BackendHttpClient", "BackendKeyValueStore", "RuntimeFileStore"],
    requiredFixtureCases: [
      "http-client-timeout",
      "key-value-read-write",
      "runtime-config-load",
      "platform-error-redaction",
      "worker-runtime-substitution"
    ]
  },
  {
    capability: "effect-sql-persistence",
    packages: ["@effect/sql"],
    backendTrigger: "tenant database persistence for shared state, audit, token metadata, and snapshots",
    backendPorts: ["TenantConnectionRepository", "AuditLogStore", "ProviderSnapshotStore"],
    requiredFixtureCases: [
      "tenant-isolation",
      "transaction-rollback",
      "migration-compatible-row",
      "redacted-secret-column",
      "stale-snapshot-query"
    ]
  },
  {
    capability: "effect-durable-workflows",
    packages: ["@effect/workflow"],
    backendTrigger: "backend-owned scheduled sync, webhook replay, and durable outbox processing",
    backendPorts: ["BackgroundSyncWorkflow", "WebhookReplayGuard", "DurableOutboxScheduler"],
    requiredFixtureCases: [
      "idempotent-replay",
      "retry-after-backoff",
      "out-of-order-event",
      "workflow-resume-after-crash",
      "tenant-cancellation"
    ]
  },
  {
    capability: "effect-cache-and-batching",
    packages: ["effect"],
    backendTrigger: "cross-user provider read-through cache, request coalescing, and batched provider reads",
    backendPorts: ["TenantProviderCache", "ProviderBatchReader", "CacheInvalidationBus"],
    requiredFixtureCases: [
      "cache-hit",
      "cache-stale-refresh",
      "request-coalescing",
      "tenant-cache-partition",
      "provider-rate-limit"
    ]
  },
  {
    capability: "effect-secret-config",
    packages: ["effect"],
    backendTrigger: "server-side config, redacted secrets, and environment-specific runtime layers",
    backendPorts: ["BackendConfigProvider", "SecretRedactionPolicy", "TenantRuntimeLayerFactory"],
    requiredFixtureCases: [
      "missing-config",
      "secret-redaction",
      "tenant-runtime-selection",
      "safe-config-export",
      "rotation-ready-secret"
    ]
  }
];

describe("backend Effect ecosystem rollout", () => {
  it("tracks backend-only Effect adoption with triggers, ports, and fixtures", () => {
    expect(backendEffectRolloutSpecs.map((spec) => spec.capability)).toEqual([
      "effect-opentelemetry",
      "effect-platform-runtime",
      "effect-sql-persistence",
      "effect-durable-workflows",
      "effect-cache-and-batching",
      "effect-secret-config"
    ]);

    for (const spec of backendEffectRolloutSpecs) {
      expect(spec.backendTrigger.length).toBeGreaterThan(24);
      expect(spec.backendPorts.length).toBeGreaterThanOrEqual(3);
      expect(spec.requiredFixtureCases.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("keeps backend-only Effect packages out of the plugin dependency graph until activated", () => {
    const packageJson = JSON.parse(
      readFileSync(join(process.cwd(), "package.json"), "utf8")
    ) as {
      readonly dependencies?: Record<string, string>;
      readonly devDependencies?: Record<string, string>;
    };
    const installedPackages = new Set([
      ...Object.keys(packageJson.dependencies ?? {}),
      ...Object.keys(packageJson.devDependencies ?? {})
    ]);

    expect(installedPackages.has("@effect/opentelemetry")).toBe(false);
    expect(installedPackages.has("@effect/platform")).toBe(false);
    expect(installedPackages.has("@effect/sql")).toBe(false);
    expect(installedPackages.has("@effect/workflow")).toBe(false);
  });

  it("documents the backend Effect todo harness in the architecture docs", () => {
    const effectArchitecture = readFileSync(
      join(process.cwd(), "docs", "effect-architecture.md"),
      "utf8"
    );
    const backendPlan = readFileSync(
      join(process.cwd(), "docs", "deep-native-with-backend.md"),
      "utf8"
    );

    expect(effectArchitecture).toContain("Backend Effect Todo Harness");
    expect(backendPlan).toContain("Backend Effect Todo Harness");
  });

  describe("future backend Effect activation todos", () => {
    backendEffectRolloutSpecs.forEach((spec) => {
      it.todo(
        `${spec.capability}: evaluate ${spec.packages.join(
          ", "
        )}, add backend ports ${spec.backendPorts.join(
          ", "
        )}, fixtures, implementation, docs, and production telemetry/security checks`
      );
    });
  });
});
