# Effect Architecture Standard

FigOps uses Effect as a typed application runtime for workflows that coordinate side effects, dependencies, failures, retries, concurrency, and provider/service calls. Effect is not the domain model.

## Layer Policy

| Layer | Effect policy |
| --- | --- |
| Domain | Keep mostly pure TypeScript. Entities, value objects, domain rules, aggregates, domain events, and ports should not perform runtime side effects. Avoid Effect imports by default. |
| Application | Preferred layer for Effect workflows. Command/query handlers and use cases may expose `handleEffect(...)` or equivalent internal workflows for orchestration, typed errors, idempotency, retries, auth checks, domain event dispatch, and coordination across ports. |
| Infrastructure | Preferred layer for Effect services/layers and adapters. Provider API clients, Figma storage adapters, cache, config, logging, telemetry, DBs, queues, and Promise-based library wrappers can use Effect internally. |
| PublicAPI / plugin bridge | Boundary layer. Keep commands, queries, events, and return contracts serializable and Promise-friendly. Convert Effect workflows with `Effect.runPromise(...)` or `Effect.runPromiseExit(...)` before crossing the mediator/plugin bridge boundary. |
| UI | Use lightly. React components and TanStack Query options should stay normal; they can call bridge/service functions that run Effects internally. Do not force every click handler into Effect. |

## Current Implementation

- Infrastructure provider adapters use `core/http/EffectProviderHttp.ts` for schema-backed REST/JSON and GraphQL transport, typed provider errors, retry/timeout handling, payload/content-type checks, and redacted decode failures.
- `core/http/EffectProviderHttp.ts` also exposes `EffectProviderHttp` as a `Context.Tag` plus `makeEffectProviderHttpLayer(...)`, so new Effect-native Application/Infrastructure workflows can depend on provider transport as a service instead of manually constructing clients.
- Settings diagnostics now exposes an Application-layer Effect workflow through `RunConnectionDiagnosticsHandler.handleEffect(...)`, while `handle(...)` remains the Promise boundary used by the mediator.
- Architecture tests forbid Effect imports in `Domain`, `UI`, and `PublicAPI` layers. `Application` and `Infrastructure` may use Effect when the workflow has enough side-effect, dependency, or failure complexity to justify it.

## Intentional Non-Goals For Now

The current plugin should not adopt the whole Effect ecosystem just because it exists. These packages become candidates when the matching product need exists:

- `@effect/opentelemetry`: add when backend or enterprise telemetry needs traces/metrics beyond local test reports.
- `@effect/platform`: add if browser/plugin/backend runtimes need shared platform abstractions beyond the current Figma/browser fetch boundary.
- `@effect/sql`: add only when a backend database exists.
- `@effect/workflow` or cluster tools: add only for backend-owned durable workflows, scheduled sync, or distributed workers.

## Backend Effect Todo Harness

Backend-only Effect adoption is tracked by `tests/architecture/effect-backend-rollout.test.ts`. The harness creates non-failing todos for future backend work while actively guarding the plugin dependency graph from backend-only packages.

Tracked backend Effect capability tracks:

- `effect-opentelemetry`: add `@effect/opentelemetry` when enterprise telemetry needs traces, metrics, provider p50/p95/p99 export, tenant correlation IDs, and redacted attributes.
- `effect-platform-runtime`: add `@effect/platform` when backend, worker, plugin, and test runtimes need shared HTTP, key-value, file/runtime, or platform error abstractions.
- `effect-sql-persistence`: add `@effect/sql` when tenant database persistence exists for shared provider snapshots, audit rows, token metadata, and transactional backend state.
- `effect-durable-workflows`: evaluate `@effect/workflow` when scheduled sync, webhook replay, durable outbox processing, crash recovery, and tenant cancellation are backend-owned.
- `effect-cache-and-batching`: use Effect cache/batching primitives when backend provider reads need cross-user request coalescing, tenant-partitioned caches, and rate-limit-aware refresh.
- `effect-secret-config`: use Effect config/redaction patterns when backend runtime layers own server-side secrets, tenant runtime selection, safe config export, and rotation-ready secret handling.

Do not install those backend-only packages in the current plugin dependency graph before the matching backend ports, fixture cases, tenant-safe implementation, docs, and production security/telemetry checks exist.

## Migration Guidance

When adding or refactoring use cases, prefer this shape:

1. Keep domain creation and validation pure.
2. Define ports in Domain for dependencies the use case needs.
3. Implement the Application workflow with Effect only when it improves orchestration clarity, typed failure handling, retry/timeout semantics, idempotency, or dependency management.
4. Keep Infrastructure implementations behind the Domain ports and use Effect internally for external systems.
5. Convert to Promise or a safe serialized envelope at PublicAPI, mediator, plugin bridge, HTTP, CLI, or UI boundaries.

Do not convert simple deterministic functions just to make them Effect-shaped. The goal is stronger boundaries and safer side effects, not a blanket rewrite.
