export type BackendDeepNativeCapabilityId =
  | "audit-trail"
  | "backend-observability"
  | "background-sync"
  | "oauth-token-custody"
  | "permission-scope-auditor"
  | "production-ha-sla"
  | "provider-integrity-monitoring"
  | "safe-write-probe-broker"
  | "scheduled-connection-health"
  | "shared-diagnostics"
  | "shared-tenant-cache"
  | "tenant-policy"
  | "webhook-service-hooks";

export interface BackendDeepNativeCapabilityDefinition {
  readonly id: BackendDeepNativeCapabilityId;
  readonly title: string;
  readonly backendPorts: readonly string[];
  readonly requiredFixtureCases: readonly string[];
  readonly notes: readonly string[];
}

export const backendDeepNativeCapabilityDefinitions: readonly BackendDeepNativeCapabilityDefinition[] =
  [
    {
      id: "oauth-token-custody",
      title: "OAuth token custody",
      backendPorts: ["TokenVault", "OAuthConnectionBroker"],
      requiredFixtureCases: [
        "authorization-code",
        "token-refresh",
        "token-revocation",
        "secret-redaction",
        "tenant-isolation"
      ],
      notes: [
        "Requires server-side OAuth/SSO flows and encrypted token custody instead of local-only PAT storage."
      ]
    },
    {
      id: "webhook-service-hooks",
      title: "provider-native webhook signatures",
      backendPorts: ["WebhookSubscriptionManager", "ProviderEventVerifier"],
      requiredFixtureCases: [
        "signature-verification",
        "event-subscription",
        "event-replay",
        "provider-secret-rotation",
        "delivery-failure"
      ],
      notes: ["Requires a public backend endpoint for provider webhooks or service hooks."]
    },
    {
      id: "background-sync",
      title: "scheduled background sync",
      backendPorts: ["ProviderEventIngestor", "BackgroundSyncScheduler"],
      requiredFixtureCases: [
        "provider-event",
        "polling-fallback",
        "event-deduplication",
        "out-of-order-event",
        "retry"
      ],
      notes: ["Requires webhooks, service hooks, or scheduled polling while the Figma plugin is closed."]
    },
    {
      id: "scheduled-connection-health",
      title: "scheduled connection health",
      backendPorts: ["ConnectionHealthScheduler", "ConnectionHealthStore"],
      requiredFixtureCases: [
        "closed-plugin-schedule",
        "provider-timeout",
        "rate-limit-backoff",
        "tenant-notification",
        "health-history"
      ],
      notes: ["Requires scheduled backend checks because Figma plugins do not run while closed."]
    },
    {
      id: "shared-tenant-cache",
      title: "shared tenant cache",
      backendPorts: ["TenantCacheProvider", "ProviderSnapshotStore"],
      requiredFixtureCases: [
        "cache-hit",
        "ttl-expiry",
        "manual-refresh",
        "tenant-isolation",
        "provider-error"
      ],
      notes: ["Requires shared tenant state; Figma clientStorage is local to the user/plugin runtime."]
    },
    {
      id: "shared-diagnostics",
      title: "shared diagnostics",
      backendPorts: ["DiagnosticReportStore", "SupportExportService"],
      requiredFixtureCases: [
        "redacted-report",
        "tenant-history",
        "cross-user-correlation",
        "support-export",
        "provider-incident"
      ],
      notes: ["Requires tenant-visible diagnostic history across users, machines, and plugin sessions."]
    },
    {
      id: "permission-scope-auditor",
      title: "permission/scope auditor",
      backendPorts: ["ProviderScopeReader", "PermissionAuditReporter"],
      requiredFixtureCases: [
        "read-scope",
        "write-scope",
        "missing-scope",
        "admin-restricted-scope",
        "tenant-policy-denial"
      ],
      notes: [
        "Requires backend-side scope inventory so admins can distinguish app support from tenant/token permission gaps."
      ]
    },
    {
      id: "safe-write-probe-broker",
      title: "safe write-probe broker",
      backendPorts: ["SafeWriteProbeBroker", "TenantApprovalPolicy"],
      requiredFixtureCases: [
        "dry-run-supported",
        "sandbox-target",
        "destructive-probe-denied",
        "rollback",
        "tenant-approval-required"
      ],
      notes: [
        "Requires tenant-approved sandbox or rollback behavior before probing write permissions safely."
      ]
    },
    {
      id: "audit-trail",
      title: "centralized audit trail",
      backendPorts: ["AuditLogWriter", "AuditLogReader"],
      requiredFixtureCases: [
        "read-event",
        "write-event",
        "redacted-secret",
        "correlation-id",
        "tenant-export"
      ],
      notes: [
        "Requires a durable backend so provider reads/writes can be audited across users and sessions."
      ]
    },
    {
      id: "tenant-policy",
      title: "tenant policy",
      backendPorts: ["TenantPolicyRepository", "ProviderAccessPolicy"],
      requiredFixtureCases: [
        "allowed-provider",
        "blocked-provider",
        "scope-policy",
        "allowed-domain",
        "policy-update"
      ],
      notes: [
        "Requires centralized tenant policy so provider access, scopes, and domains can be governed."
      ]
    },
    {
      id: "provider-integrity-monitoring",
      title: "provider integrity monitoring",
      backendPorts: ["ProviderCanaryScheduler", "ProviderIntegrityAlertSink"],
      requiredFixtureCases: [
        "docs-canary",
        "api-canary",
        "untrusted-redirect",
        "content-type-drift",
        "malicious-response-alert"
      ],
      notes: [
        "Requires backend-side scheduled canaries, anomaly detection, and alert delivery across tenants."
      ]
    },
    {
      id: "backend-observability",
      title: "backend observability",
      backendPorts: ["ProviderTelemetrySink", "ProviderHealthReader"],
      requiredFixtureCases: [
        "provider-latency",
        "provider-error",
        "rate-limit",
        "retry-exhausted",
        "tenant-health"
      ],
      notes: [
        "Requires backend-side telemetry to measure real provider p50/p95/p99 latency and failure tails."
      ]
    },
    {
      id: "production-ha-sla",
      title: "production HA/SLA",
      backendPorts: ["DeploymentTopologyReader", "IncidentResponseRunbook", "BackupRestoreVerifier"],
      requiredFixtureCases: [
        "deployment-topology",
        "alerting",
        "load-evidence",
        "incident-response",
        "backup-restore"
      ],
      notes: [
        "Requires production deployment topology, alerting, load evidence, incident response, backup/restore, and operational ownership."
      ]
    }
  ];

export const backendDeepNativeCapabilities: readonly string[] =
  backendDeepNativeCapabilityDefinitions.map((capability) => capability.title);

export const backendDeepNativeCapabilityIds: readonly BackendDeepNativeCapabilityId[] =
  backendDeepNativeCapabilityDefinitions.map((capability) => capability.id);

export const providerBackendDeepNativeCapabilityIds: readonly BackendDeepNativeCapabilityId[] =
  backendDeepNativeCapabilityIds.filter((capability) => capability !== "production-ha-sla");
