# Deep Native With A Backend

This is the future track for capabilities that cannot be reliably delivered by a Figma plugin alone. The plugin-local current-file build should keep these as explicit backend work, not hidden assumptions inside provider adapters.

## Cloudflare Worker Starting Point

The current backend scaffold uses `apps/api` as a Cloudflare Worker boundary and `packages/contracts` for plugin/backend DTOs. The implemented route surface is intentionally explicit: `/api/health`, OAuth start/callback placeholders, `/api/plugin/session`, `/api/handoff/sync`, `/api/usage`, `/api/webhooks/provider-event`, `/api/jobs/:jobId`, `/api/realtime/session`, and `/v1/projects`.

Storage and async work are modeled through ports before product claims are made: plugin sessions write to KV, usage events and backend job status write to D1, generated handoff artifacts write to R2, and queued backend work delegates to a Cloudflare Queue binding. REST remains the plugin command/query boundary, provider webhooks enter through a normalized event-ingestion use case, job status can be polled from the plugin, and realtime sessions are delegated to a hub port only when a deployed backend provides one. Routes that need OAuth secrets, storage bindings, queues, or realtime bindings return explicit unconfigured errors until a deployed Worker provides those bindings. This keeps the plugin usable without a deployed backend while giving the backend track a concrete TDD path.

`docs/backend-boundary-capability-matrix.md` is the promotion gate for this track. It distinguishes plugin-local behavior, backend routes that are implemented in the scaffold, scaffolded routes that intentionally return unconfigured errors, and backend-only/deployed-only work. A route existing in `apps/api` is not enough to claim deployed backend support.

## Backend-Only Capability Tracks

The backend deep-native todo harness covers every cataloged provider across twelve backend-only workstreams:

- **OAuth token custody:** OAuth/SSO connection brokering, encrypted token storage, refresh, revocation, secret redaction, and tenant isolation.
- **Background sync:** webhooks/service hooks where available, polling fallback where they are not, event deduplication, retry, and out-of-order handling.
- **Shared tenant cache:** shared provider snapshots, TTL expiry, manual refresh, tenant isolation, and provider-error handling.
- **Audit trail:** durable read/write audit events, redacted payloads, correlation IDs, and tenant export.
- **Tenant policy:** provider allow/block lists, scope policy, allowed domains, and policy updates.
- **Backend observability:** real provider latency, p50/p95/p99 tails, provider errors, retry exhaustion, rate limits, and tenant health.
- **Provider integrity monitoring:** scheduled docs/API canaries, suspicious redirect detection, content-type drift detection, malicious-response anomaly alerts, and support-visible escalation history.
- **Webhook/service hooks:** native provider event subscriptions, provider-specific signature validation, replay protection, and provider-specific event mapping. Generic normalized intake exists in the scaffold; provider-native verification remains a backend-release gate.
- **Scheduled connection health:** tenant-aware recurring checks for token expiry, revoked scopes, blocked base URLs, and provider availability.
- **Shared diagnostics:** durable setup diagnostics across plugin sessions, team admins, provider environments, and tenant support workflows.
- **Permission/scope auditor:** server-side scope inspection, least-privilege recommendations, token drift detection, and admin-readable permission reports.
- **Safe write-probe broker:** non-destructive write validation where providers support dry runs or safe probes, with audit and rollback boundaries.

These workstreams intentionally sit outside `implementedCapabilities` until backend ports, fixtures, app wiring, and docs exist.

## Todo Harness

The future backend work is tracked in:

- `tests/provider-adapters/backend-deep-native-rollout-specs.ts`
- `tests/provider-adapters/backend-deep-native-rollout.test.ts`
- `tests/architecture/effect-backend-rollout.test.ts`

The harness generates non-failing todo tests for every cataloged provider except `none`. A backend capability can be activated only after it has:

1. Backend ports.
2. Fixture cases for success, failure, tenant isolation, and provider edge cases.
3. Tenant-safe implementation.
4. Provider-specific docs.
5. App composition wiring.
6. Explicit capability/depth metadata updates.

## Backend Effect Todo Harness

The Effect-specific backend harness tracks when the broader Effect ecosystem becomes worth adding:

- `@effect/opentelemetry` for backend traces, metrics, provider latency tails, tenant health, and redacted telemetry attributes.
- `@effect/platform` for shared backend/plugin/worker runtime abstractions once fetch, key-value storage, files, runtime config, or platform errors need common treatment.
- `@effect/sql` for tenant database repositories, audit tables, provider snapshots, transaction rollback, and migration-compatible persistence.
- `@effect/workflow` or equivalent durable workflow tooling for scheduled sync, webhook replay, durable outbox processing, retry-after backoff, crash recovery, and tenant cancellation.
- Core Effect cache/batching/config/redaction patterns for tenant-partitioned caches, request coalescing, backend runtime layers, and server-side secret handling.

These stay as todo tests until the relevant backend capability has ports, fixtures, implementation, docs, and production observability/security checks ready.

## Backend Boundary Rules

Backend work should enter through ports, not direct imports into slices:

- Token custody belongs behind auth/provider-connection ports.
- Background sync belongs behind event ingestion and scheduler ports.
- Shared cache belongs behind tenant cache/provider snapshot ports.
- Audit belongs behind audit writer/reader ports.
- Tenant policy belongs behind provider access-policy ports.
- Observability belongs behind telemetry/health ports.
- Provider integrity monitoring belongs behind tenant canary and alerting ports.
- Webhook/service hooks belong behind provider event-ingestion ports.
- Scheduled health belongs behind tenant scheduler and connection-check ports.
- Shared diagnostics belongs behind tenant diagnostics repository ports.
- Permission/scope auditing belongs behind provider permission-inspection ports.
- Safe write probes belong behind write-probe broker ports that can prove an operation without mutating customer data.

The Figma plugin remains a client. Provider-specific DTO parsing can still live in Infrastructure, but backend-only behavior should not be modeled as if `figma.clientStorage` or plugin runtime timers can provide it.

Plugin-side diagnostics should stay limited to local setup validation, manifest-domain checks, provider-specific format checks, and safe non-mutating probes. Backend-assisted diagnostics are the right boundary for tenant-wide token-scope inventory, admin consent drift, support-visible diagnostic history, scheduled health, observability, and safe write probes.

## Suggested TDD Order

1. Add the backend port in the owning slice or shared kernel.
2. Add red tests for one provider and one capability track.
3. Implement the smallest backend-facing adapter or fake backend service.
4. Add tenant isolation and redaction tests before any token or audit work is considered green.
5. Register the backend capability in app composition.
6. Remove or convert the matching todo tests only for that provider/capability.
