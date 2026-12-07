# Backend Boundary Capability Matrix

This matrix is the backend truthfulness gate for FigOps. It keeps plugin-local behavior, backend route scaffolding, deployed-backend capability, and backend-only todo work visibly separate.

Sources checked on 2026-06-09:

- Figma manifest and plugin runtime docs: https://developers.figma.com/docs/plugins/manifest/ and https://developers.figma.com/docs/plugins/how-plugins-run/
- Cloudflare Workers bindings and storage docs: https://developers.cloudflare.com/workers/runtime-apis/bindings/ and https://developers.cloudflare.com/workers/platform/storage-options/
- Cloudflare Workers testing guidance: https://developers.cloudflare.com/workers/best-practices/workers-best-practices/

## Boundary Rule

Backend scaffold/API exists. The Cloudflare Worker-style API boundary is present in `apps/api`, and browser-safe request/response contracts are present in `packages/contracts`.

Do not claim deployed backend support until the capability has route evidence, port/use-case evidence, storage or binding evidence, tenant/security evidence, deterministic tests, docs, and deployment evidence. Figma plugin calls are also constrained by the Figma manifest: `networkAccess.allowedDomains` must allow the backend domain before the imported plugin can call it.

The plugin must continue to support backend-free current-file workflows through `figma.clientStorage`, Figma node plugin data, direct provider calls allowed by the manifest, and explicit user-triggered sync while the plugin is open.

## Status Vocabulary

- **plugin-local-implemented:** Implemented inside the Figma plugin runtime or current Figma document, without assuming a deployed backend.
- **backend-route-implemented:** A route, shared contract, use case, and deterministic test exist, but deployed binding/tenant evidence may still be missing.
- **backend-scaffold-unconfigured:** A route or contract exists but returns an explicit unconfigured error unless required backend secrets, bindings, queues, Durable Objects, or provider verification are supplied.
- **backend-deployed-required:** The capability can only be claimed after a deployed Worker and tenant-safe production evidence exist.
- **backend-only-todo:** The work is intentionally tracked as future backend capability and must stay todo until ports, fixtures, implementation, docs, security, and deployment evidence exist.

## Capability Evidence Matrix

| Capability | Runtime owner | Current status | Evidence now | Promotion evidence still required | Allowed claim |
| --- | --- | --- | --- | --- | --- |
| Backend health `/api/health` | Cloudflare Worker API | backend-route-implemented | `packages/contracts/src/api.ts`, `apps/api/src/Presentation/ApiRouter.ts`, tests/api and tests/integration route coverage | deployment evidence for a Worker URL, CORS/domain review, and monitoring binding evidence | Local backend scaffold health route is implemented. |
| OAuth start `/api/auth/start` | Cloudflare Worker API | backend-scaffold-unconfigured | `packages/contracts/src/api.ts`, `apps/api/src/Presentation/ApiRouter.ts`, tests/api verify explicit `oauth-not-configured` behavior | OAuth provider registration, encrypted token storage, tenant isolation, secret rotation, callback validation, deployment evidence, and OAuth evidence | OAuth route placeholder exists; OAuth token custody is not implemented. |
| OAuth callback `/api/auth/callback` | Cloudflare Worker API | backend-scaffold-unconfigured | `packages/contracts/src/api.ts`, `apps/api/src/Presentation/ApiRouter.ts`, tests/api verify explicit `oauth-not-configured` behavior | OAuth provider registration, callback state/nonce validation, encrypted token storage, tenant isolation, secret rotation, deployment evidence, and OAuth evidence | OAuth callback placeholder exists; OAuth token custody is not implemented. |
| Plugin session `/api/plugin/session` | Cloudflare Worker API | backend-route-implemented | `packages/contracts/src/pluginSession.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Application/BackendStateUseCases.ts`, apps/api storage ports, tests/api, tests/contracts, and tests/integration | KV/D1 binding evidence, deployed Worker smoke, tenant isolation review, session expiry/revocation evidence, and deployment evidence | Plugin session contract and route are implemented in the backend scaffold. |
| Handoff sync `/api/handoff/sync` | Cloudflare Worker API plus queue port | backend-route-implemented | `packages/contracts/src/handoffSync.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Application/BackendStateUseCases.ts`, `apps/api/src/Infrastructure/CloudflareBackendWorkQueue.ts`, tests/api, tests/contracts, and tests/integration | Queue binding evidence, R2/D1 persistence evidence, worker deployment evidence, tenant isolation, idempotency/retry review, and deployment evidence | Handoff sync can queue local backend jobs when backend ports are configured. |
| Provider webhook intake `/api/webhooks/provider-event` | Cloudflare Worker API plus provider event port | backend-scaffold-unconfigured | `packages/contracts/src/backendTransport.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Presentation/ApiRouter.ts`, tests/api and tests/integration cover generic secret rejection/queueing | provider-native signature verification, replay protection, provider subscription evidence, tenant isolation, provider-native fixtures, deployment evidence, and provider-native webhook evidence | Generic webhook intake scaffold exists; provider-native webhooks are not production-supported. |
| Backend job polling `/api/jobs/:jobId` | Cloudflare Worker API plus backend job repository | backend-route-implemented | `packages/contracts/src/backendTransport.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Application/BackendStateUseCases.ts`, tests/api and tests/integration cover status response | D1 binding evidence, deployed Worker smoke, tenant authorization, job lifecycle observability, and deployment evidence | Plugin-visible job polling route is implemented in the scaffold. |
| Realtime session `/api/realtime/session` | Cloudflare Worker API plus realtime hub port | backend-scaffold-unconfigured | `packages/contracts/src/backendTransport.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Presentation/ApiRouter.ts`, tests/api and tests/integration prove delegated hub behavior when a hub is injected | Durable Object or equivalent binding evidence, WebSocket deployment evidence, tenant authorization, fallback polling evidence, and deployment evidence | Realtime route delegates to a hub port; production realtime is not implemented. |
| Usage events `/api/usage` | Cloudflare Worker API plus usage repository | backend-route-implemented | `packages/contracts/src/usage.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Application/BackendStateUseCases.ts`, tests/api, tests/contracts, tests/integration, and tests/performance/backend-performance.test.ts | D1 binding evidence, tenant isolation, retention/privacy policy, deployed Worker smoke, observability, and deployment evidence | Usage event route is implemented in the backend scaffold. |
| Project creation `/v1/projects` | Cloudflare Worker API plus project repository | backend-route-implemented | `packages/contracts/src/projects.ts`, `packages/contracts/src/api.ts`, `apps/api/src/Application/CreateProjectUseCase.ts`, `apps/api/src/Domain/Project.ts`, tests/api and tests/contracts | D1 binding evidence, tenant ownership rules, auth/session enforcement, deployment evidence, and production storage evidence | Project creation route and contract are implemented in the scaffold. |
| Local settings and credential storage | Figma plugin | plugin-local-implemented | settings slice, storage ports, Figma clientStorage implementation, provider setup diagnostics, and runtime tests | Backend OAuth token custody evidence if central account linking is claimed | User-local settings can be stored in the plugin. Central tenant credential custody is not claimed. |
| Local outbox, cache, and handoff history | Figma plugin and current Figma document | plugin-local-implemented | local outbox tests, stale-while-revalidate tests, document handoff history tests, and `docs/deep-native-without-backend.md` | Backend queue/cache/audit deployment evidence if cross-user durability is claimed | Backend-free resilience exists while the user opens the plugin. |
| Local preview backend client | Figma plugin local storage | plugin-local-implemented | `src/app/backend/LocalPreviewBackendClient.ts`, `tests/integration/local-preview-backend-client.integration.test.ts`, `tests/app/composition.test.ts`, `tests/ui/codegen-progressive-disclosure.test.tsx`, and `docs/save-policy.md` exercise plugin session, usage, handoff sync, generated artifact, job-status contracts, mediator wiring, and the codegen auto-save flow through local storage with redaction. | Deployed Worker, D1/KV/R2/Queue bindings, tenant isolation, auth, backend security, and deployment evidence if shared team persistence is claimed. | A local preview can auto-save backend-shaped handoff drafts on one device. It is not shared tenant state, OAuth custody, background sync, or deployed backend support. |

## Backend-Only Enterprise Capability Todos

| Capability | Runtime owner | Current status | Evidence now | Promotion evidence still required | Allowed claim |
| --- | --- | --- | --- | --- | --- |
| OAuth token custody | Backend provider connection service | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | ports, fixtures, encrypted storage, tenant isolation, secret redaction, docs, deployment evidence | Backend-only roadmap item. |
| provider-native webhook signatures | Backend provider event verifier | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | provider-specific verifier ports, signature fixtures, replay protection, subscription docs, tenant isolation, deployment evidence | Backend-only roadmap item. |
| scheduled background sync | Backend scheduler and queue worker | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | scheduler/queue ports, provider polling/webhook fixtures, retry/backoff, tenant isolation, deployment evidence | Backend-only roadmap item. |
| scheduled connection health | Backend connection health scheduler | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | connection health scheduler/store ports, provider timeout/rate-limit fixtures, tenant notification, health history, deployment evidence | Backend-only roadmap item. |
| shared tenant cache | Backend tenant cache/provider snapshot store | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | tenant cache ports, TTL fixtures, provider-error handling, tenant isolation, deployment evidence | Backend-only roadmap item. |
| shared diagnostics | Backend diagnostic report store | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | diagnostic report/support export ports, redacted report fixtures, cross-user correlation, tenant history, deployment evidence | Backend-only roadmap item. |
| centralized audit trail | Backend audit writer/reader | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | durable audit storage, redaction, correlation IDs, tenant export, retention policy, deployment evidence | Backend-only roadmap item. |
| tenant policy | Backend tenant policy service | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | provider allow/block policy, scope policy, allowed-domain policy, admin authorization, deployment evidence | Backend-only roadmap item. |
| permission/scope auditor | Backend provider permission inspection service | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | provider scope readers, least-privilege reports, missing-scope fixtures, tenant isolation, deployment evidence | Backend-only roadmap item. |
| safe write-probe broker | Backend write-probe broker | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | non-destructive probe evidence, rollback or sandbox boundaries, tenant approval, audit, deployment evidence | Backend-only roadmap item. |
| provider integrity monitoring | Backend provider canary scheduler | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | provider canary scheduler/alert sink ports, docs/API canary fixtures, untrusted redirect/content drift fixtures, deployment evidence | Backend-only roadmap item. |
| backend observability | Backend telemetry and health platform | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | provider telemetry sink/health reader ports, p50/p95/p99 latency/error/rate-limit fixtures, tenant health, deployment evidence | Backend-only roadmap item. |
| production HA/SLA | Backend deployment platform | backend-only-todo | tests/provider-adapters/backend-deep-native-rollout.test.ts and tests/provider-adapters/backend-deep-native-rollout-specs.ts | production deployment topology, alerting, load evidence, incident response, backup/restore, deployment evidence | Backend-only roadmap item. |

## Promotion Checklist

A backend capability can move out of scaffold/todo status only when all of these are true:

1. Public contract exists in `packages/contracts`.
2. Route or backend worker boundary exists in `apps/api`.
3. Application use case coordinates ports rather than direct platform calls.
4. Infrastructure implementation has Cloudflare binding or external provider evidence.
5. Security evidence covers authentication, authorization, redaction, payload caps, tenant isolation, and provider trust.
6. Tests cover success, failure, malformed input, tenant isolation, and provider edge cases.
7. Docs name current limitations and exact allowed claims.
8. Deployment evidence names environment, URL/domain, binding configuration, artifact/version, and smoke result.

Until that checklist is met, the correct product language is backend scaffold, backend route implemented, or backend-only todo, not deployed backend support.
