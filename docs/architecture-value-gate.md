# Architecture Value Gate

This ledger keeps architecture intentional. An abstraction must pay rent: it should make future change cheaper, reduce real risk, make provider implementation deeper, make the product easier to use, or remove ambiguity for engineers. If it stops doing that, delete or simplify it.

Source basis: `docs/engineering-doctrine.md`, `docs/core-boundary-map.md`, `docs/effect-architecture.md`, `docs/testing-governance.md`, `docs/backend-boundary-capability-matrix.md`, `tests/architecture`, `tests/meta/test-harness-manifest.ts`, and the current `src/core` package map.

Architecture rules remain the same: Clean Architecture, SOLID, Ports and Adapters, DDD/CQRS where useful, and TDD. This document adds traceability, not more ceremony.

## Major Seam Ledger

| Owned seam | Value Gate answer | Evidence now | Refactor/removal trigger | Verification lane |
| --- | --- | --- | --- | --- |
| seam:vertical-slice-clean-architecture | makes future change cheaper and removes ambiguity for engineers | `src/modules/*/{Domain,Application,Infrastructure,UI,PublicAPI}`, `tests/architecture/module-boundaries.test.ts`, `docs/engineering-doctrine.md` | simplify or collapse only for a slice that has no external runtime, provider, UI, or PublicAPI variation; refactor if layer folders exist but dependencies leak inward | `pnpm lint`, `pnpm test:governance`, `pnpm typecheck` |
| seam:mediator-cqrs-publicapi | removes ambiguity for engineers and reduces real risk | `src/core/messaging`, `src/modules/*/PublicAPI`, `src/app/MediatorSetup.ts`, `tests/architecture/public-api-contracts.test.ts`, CQRS tests | delete or simplify a command/query/event when no cross-slice/runtime caller exists; retire handlers that only proxy one local pure function | `pnpm test`, `pnpm test:governance`, `pnpm lint` |
| seam:provider-ports-and-adapters | makes provider implementation deeper and makes future change cheaper | provider Domain ports, Infrastructure adapters, provider contract fixtures, provider capability evidence, setup diagnostics | merge or retire an adapter abstraction if a provider is unsupported with no roadmap evidence, or if shared base code hides provider-specific semantics | `pnpm test:providers`, `pnpm test:integration`, `pnpm test:governance` |
| seam:generated-openapi-dto-boundary | reduces real risk and removes ambiguity for engineers | `docs/openapi`, `src/generated/openapi`, provider contract tests, PublicAPI DTO boundary tests | refactor or delete generated clients that have no adapter, fixture, sample, or provider roadmap; keep DTOs out of Domain/Application/PublicAPI | `pnpm generate:openapi`, `pnpm test:providers`, `pnpm typecheck` |
| seam:effect-application-infrastructure-runtime | reduces real risk for side effects, retries, typed failures, and dependencies | `docs/effect-architecture.md`, `src/core/http/EffectProviderHttp.ts`, `tests/architecture/effect-architecture.test.ts` | simplify to Promise/plain TypeScript if the workflow is deterministic, pure, or has no typed failure/dependency/retry value | `pnpm test:governance`, `pnpm test:providers`, `pnpm typecheck` |
| seam:core-shared-kernel | makes future change cheaper only when repeated logic is stable | `docs/core-boundary-map.md`, `tests/architecture/core-boundary-map.test.ts`, current `src/core/*` packages | delete, merge, or move back into a slice when a core helper serves one feature, encodes slice policy, or lacks focused tests | `pnpm test:governance`, `pnpm lint`, `pnpm typecheck` |
| seam:figma-plugin-bridge-runtime | reduces real risk and makes the product easier to use | plugin bridge validators, runtime smoke tests, Figma preflight, manual runtime ledger | refactor bridge messages when UI/sandbox payloads become ambiguous, unbounded, unsafe, or no longer map to a user workflow | `pnpm test:runtime`, `pnpm figma:preflight`, `pnpm test:governance` |
| seam:backend-contracts-worker-boundary | reduces real risk and removes ambiguity for engineers | `apps/api`, `packages/contracts`, backend tests, backend boundary capability matrix | defer, delete, or simplify backend routes that have no product claim, no storage/binding evidence, or no tenant/security plan | `pnpm test:backend`, `pnpm test:integration`, `pnpm test:governance` |
| seam:ui-query-form-workflow-surface | makes the product easier to use and reduces state-management risk | TanStack Query/Form usage, workflow shell tests, UI HCI docs, panel tests | simplify state machinery when local React state is enough; refactor if users see repeated CTAs, unclear next actions, or hidden failure recovery | `pnpm test`, focused `tests/ui/...`, `pnpm test:e2e` |
| seam:security-performance-release-governance | reduces real risk and removes ambiguity for engineers | security hardening docs/tests, performance p50/p95/p99 reports, release claim matrix, dependency governance | delete or merge governance checks that fail on non-actionable noise; add checks when a release, security, or performance claim has no proof | `pnpm test:governance`, `pnpm test:performance`, release lanes |

## Core Package Value Gate

Each `src/core` package is allowed only while it stays shared, dependency-aware, and focused. Repeated equivalent logic, focused tests, and a small API surface are the promotion rule.

| Core entry | Value Gate answer | Owner/trigger |
| --- | --- | --- |
| core:cache `src/core/cache` | reduces real risk for stale-while-revalidate and storage-backed reads | owner: resilience; trigger: keep only shared cache ports/helpers. |
| core:codegen `src/core/codegen` | makes future framework generation cheaper | owner: code-generation/settings; trigger: keep only shared framework/component-map vocabulary. |
| core:design `src/core/design` | makes provider/output implementation deeper from one source model | owner: code-generation/implementation-intake; trigger: keep target-independent design AST shapes. |
| core:errors `src/core/errors` | reduces real risk from unsafe cross-boundary failures | owner: security/runtime; trigger: keep AppError/redaction generic. |
| core:figma `src/core/figma` | removes ambiguity around Figma runtime values | owner: runtime/codegen/task; trigger: keep portable value models, not feature policy. |
| core:http `src/core/http` | reduces provider transport risk | owner: provider infrastructure; trigger: keep transport/schema helpers, not provider business rules. |
| core:ids `src/core/ids` | removes ambiguity for correlation and traceability | owner: audit/outbox/diagnostics; trigger: keep generic typed IDs only. |
| core:implementation `src/core/implementation` | makes returned-code comparison cheaper | owner: implementation-intake/codegen; trigger: keep shared implementation AST vocabulary only. |
| core:messaging `src/core/messaging` | removes cross-slice coupling risk | owner: application composition; trigger: keep mediator contracts generic. |
| core:platform `src/core/platform` | makes provider implementation deeper and more honest | owner: provider honesty; trigger: keep catalogs/evidence metadata, not live clients. |
| core:plugin-bridge `src/core/plugin-bridge` | reduces UI/sandbox boundary risk | owner: runtime/security; trigger: keep safe envelopes and validation primitives. |
| core:product `src/core/product` | removes ambiguity for productized capability claims | owner: product strategy; trigger: keep strategy metadata, not implementation. |
| core:security `src/core/security` | reduces real security risk | owner: security; trigger: keep shared URL/content/text policies. |
| core:storage `src/core/storage` | makes local/backend storage variation cheaper | owner: settings/task/resilience; trigger: keep storage ports and generic wrappers. |
| core:text `src/core/text` | makes repeated pure text handling cheaper | owner: shared helpers; trigger: delete if it becomes UI copy or provider prose. |
| core:types `src/core/types` | reduces DTO/type drift risk | owner: public contracts; trigger: keep type-only helpers. |
| core:ui `src/core/ui` | makes repeated UI infrastructure cheaper | owner: UI; trigger: keep generic query/invalidation primitives, not feature panels. |
| core:validation `src/core/validation` | reduces boundary input risk | owner: security/runtime; trigger: keep primitive guards, not slice schemas. |

## Test Harness Lane Value Gate

Every lane must have a clear cost/cadence trigger. If a lane becomes noisy, redundant, or too expensive for its cadence, refactor the lane, narrow it, or move it to release/opt-in.

| Lane | Value Gate answer | Command | Cost/cadence trigger |
| --- | --- | --- | --- |
| lane:default | reduces real regression risk | `vitest run --exclude tests/performance/** --exclude tests/integration/** --exclude tests/live-providers/**` | cost/cadence trigger: inner-loop deterministic lane; keep broad but exclude expensive/live tests. |
| lane:api | removes backend contract ambiguity | `vitest run --config vitest.config.node.ts tests/api tests/contracts` | cost/cadence trigger: cheap Worker/contracts lane; run when API or shared contracts change. |
| lane:backend | reduces backend boundary risk | `pnpm test:api && vitest run --config vitest.config.node.ts tests/integration/api-contract-router.integration.test.ts tests/integration/plugin-backend-api.integration.test.ts tests/integration/plugin-backend-transport.integration.test.ts && vitest run tests/performance/backend-performance.test.ts` | cost/cadence trigger: moderate pre-push/release lane; run for backend routes, contracts, or backend performance claims. |
| lane:contracts | removes provider DTO ambiguity | `vitest run --config vitest.config.node.ts tests/provider-contracts` | cost/cadence trigger: moderate lane; run for provider DTOs, adapters, and external message contracts. |
| lane:integration | reduces seam-integration risk | `vitest run --config vitest.config.node.ts tests/integration` | cost/cadence trigger: moderate lane; run when production seams or app composition change. |
| lane:providers | makes provider implementation deeper and honest | `vitest run --config vitest.config.node.ts tests/provider-contracts tests/provider-adapters tests/platform tests/settings-management` | cost/cadence trigger: provider lane; run when catalog, adapters, setup diagnostics, or provider docs change. |
| lane:runtime | reduces Figma runtime risk | `vitest run tests/app/figma-runtime-readiness.test.ts tests/app/figma-runtime-smoke.test.ts tests/app/figma-selected-node-codegen.test.ts tests/app/figma-import-preflight.test.ts tests/core/plugin-bridge.test.ts` | cost/cadence trigger: cheap release/runtime lane; run when manifest, bridge, Figma APIs, or codegen runtime change. |
| lane:ui-rubric | makes designer-facing UI easier to use and removes rubric ambiguity | `vitest run tests/ui/ui-rubric-evidence.test.ts tests/docs/ui-ux-grading-rubric.test.ts tests/ui/workflow-map-ui-alignment.test.tsx tests/ui/workflow-shell.test.tsx tests/ui/panels.test.tsx tests/ui/designer-polish.test.tsx tests/ui/visual-state-regression.test.tsx tests/ui/settings-progressive-disclosure.test.tsx tests/ui/codegen-progressive-disclosure.test.tsx tests/ui/async-action-guards.test.tsx` | cost/cadence trigger: moderate UI governance lane; run when workflow views, shared surfaces, rubric scoring, accessibility, copy, visual states, or manual UI evidence rules change. |
| lane:visual-regression | makes designer-facing UI safer | `vitest run tests/ui/visual-state-regression.test.tsx tests/visual-qa` | cost/cadence trigger: moderate UI lane; run for visual states and Visual QA changes. |
| lane:e2e | makes product workflows easier to trust | `playwright test` | cost/cadence trigger: expensive browser lane; run for release, workflow shell, and browser behavior changes. |
| lane:dast-lite | reduces browser-visible security risk | `playwright test tests/e2e/security-dast.e2e.ts --project=chromium-desktop` | cost/cadence trigger: moderate security lane; run when bridge, rich text, URL input, or hostile provider content surfaces change. |
| lane:provider-samples | removes provider sample ambiguity | `vitest run --config vitest.config.node.ts tests/platform/provider-api-samples.test.ts` | cost/cadence trigger: cheap provider-evidence lane; run when sample profiles or provider docs change. |
| lane:provider-drift | reduces API drift risk | `vitest run --config vitest.config.node.ts tests/platform/provider-drift-checks.test.ts` | cost/cadence trigger: cheap drift lane; run when provider drift handling changes. |
| lane:provider-live-public | reduces low-cost live drift risk | `node scripts/run-provider-live-tests.mjs public-read` | cost/cadence trigger: opt-in live lane; run only when network/live canary review is intended. |
| lane:provider-live-sandbox | makes enterprise provider claims deeper | `node scripts/run-provider-live-tests.mjs sandbox` | cost/cadence trigger: opt-in credentialed lane; run only with approved sandbox/customer config. |
| lane:coverage | reduces silent test erosion risk | `vitest run --coverage --exclude tests/performance/**` | cost/cadence trigger: expensive full-CI lane; run for coverage-sensitive releases and broad source changes. |
| lane:mutation-dry | removes mutation-tooling ambiguity | `stryker run --dry-run` | cost/cadence trigger: moderate pre-push lane; run when mutation config or high-risk pure logic scope changes. |
| lane:mutation | reduces test-quality risk in high-risk logic | `stryker run` | cost/cadence trigger: expensive release lane; run only for release or high-risk sanitizer/cache/visual-diff logic review. |
| lane:governance | removes ambiguity for engineers | `vitest run --config vitest.config.node.ts tests/meta tests/docs` | cost/cadence trigger: cheap governance lane; run for docs, doctrine, release, architecture, and evidence changes. |
| lane:typescript-diagnostics | makes future TypeScript change cheaper | `node scripts/check-typescript-diagnostics.mjs` | cost/cadence trigger: moderate static lane; run when large refactors, generated clients, or TypeScript settings change. |
| lane:typescript-diagnostics-all | localizes compiler-cost risk | `node scripts/check-typescript-diagnostics.mjs --all-projects` | cost/cadence trigger: release static lane; run when workspace project boundaries, API, or contracts change. |
| lane:performance | reduces hot-path latency risk | `vitest run tests/performance` | cost/cadence trigger: expensive performance lane; run when hot paths, cache, provider reads, UI rendering, or p50/p95/p99 budgets change. |
| lane:security-osv | reduces supply-chain risk | `node scripts/run-osv-scanner.mjs` | cost/cadence trigger: network advisory lane; run during dependency/security review. |
| lane:security-socket | reduces supply-chain risk with quota limits | `node scripts/run-socket-scan.mjs` | cost/cadence trigger: quota-sensitive opt-in lane; run only when Socket token/quota policy permits. |
| lane:dependency-updates | removes dependency upgrade ambiguity | `node scripts/check-dependency-updates.mjs --workspace` | cost/cadence trigger: cheap static lane; run before package/lockfile updates and release dependency review across root, API, contracts, workspace dependency specs, and `pnpm dlx` tool pins. |
| lane:figma-preflight | reduces real Figma import risk | `node scripts/figma-import-preflight.mjs` | cost/cadence trigger: cheap release lane; run after build and before manual Figma import. |

## Promotion And Deletion Rules

- Add a new architecture seam only when a failing test, provider/runtime variation, security/release risk, or repeated responsibility proves the need.
- Add a new core package only when it has focused tests and a row in this ledger plus `docs/core-boundary-map.md`.
- Add a new test lane only when it has a command, cost/cadence trigger, source evidence, and a clear owner.
- Delete or simplify abstractions when they become one-off wrappers, duplicate a stronger boundary, hide provider-specific behavior, slow feedback without finding issues, or preserve a roadmap claim with no product evidence.
- TDD still comes first: red, green, refactor. This ledger records why the resulting structure should stay.
