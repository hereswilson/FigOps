# Testing Governance

FigOps uses meta tests to keep the test suite aligned with the product architecture as new slices, providers, generated contracts, and runtime features are added. These are coverage governance tests: they do not assert that every TypeScript type has a direct unit test, but they do assert that every meaningful boundary has the right test lane.

## Slice/Layer Coverage

Every module under `src/modules` must be represented in the governance matrix when it has source files. Each implemented Clean Architecture layer must map to concrete test files:

- Domain
- Application
- Infrastructure
- UI
- PublicAPI

No production slice should remain partially layered once it owns user-facing or cross-provider behavior. Early spike code may start narrower, but promotion into a productized slice requires all five layers plus concrete test evidence in `tests/meta/testing-governance.test.ts`.

## Feature Coverage

Feature-level promises live in `docs/plan-checklist.md` and the competitive/product envelope. A feature that becomes real code should have a matching test lane before the checklist is marked complete.

## Source-Test Obligation Governance

New production source files, including new production source files added during feature work, must either be named directly by a non-meta test or be added to the source-test obligation manifest with concrete test evidence and typed lanes such as domain, application, integration, UI, runtime, security, resilience, contract, composition, accessibility, or performance. This makes governance turn red when code is added without a corresponding test decision.

The obligation test also infers required lanes from stable architecture signals:

- `Domain`, `Application`, `Infrastructure`, `PublicAPI`, and `UI` paths require their matching layer evidence.
- Composition roots and provider bundles require composition evidence.
- UI components and interaction helpers require UI evidence, with accessibility evidence for panels, content, boundaries, indicators, and overlay interactions.
- Adapters, repositories, registries, resolvers, readers, writers, storage, HTTP, GraphQL, and provider probes require integration evidence.
- Public API messages, ports, DTOs, and contracts require contract evidence.
- Auth, permission, diagnostics, bridge, trusted-content, sanitizer, credential, and URL boundary code requires security evidence.
- Cache, outbox, stale/last-known data, replay, handoff history, audit, health, degraded state, versioning, `clientStorage`, and plugin-data code requires resilience evidence.
- Figma/plugin bridge, Dev Resource, codegen selection, `clientStorage`, plugin-data, and `showUI` surfaces require runtime evidence.
- Hot paths such as visual/design ASTs, implementation ASTs, parsers, compilers, snapshots, component maps, caches, stale-while-revalidate, and rich-text sanitization require performance evidence.

## Provider Coverage

Every cataloged provider must have:

- platform metadata in `platformProviderCatalog`
- provider setup/readiness documentation
- sample/API profile coverage
- diagnostic guidance
- API contract strategy coverage

Every implemented provider capability should have provider adapter, fixture, or provider contract tests. Backend-only provider work stays in the backend rollout todo harness.

## Live Provider Testing

Live provider tests are opt-in and excluded from default verification. The lane has three operating modes: public-read canaries for safe unauthenticated provider drift signal, credentialed sandbox probes for tenant-bound APIs, and customer-owned demo probes for enterprise or on-premise environments.

The live harness must keep read-only checks separate from write probes. Public canaries must stay HTTPS, read-only, unauthenticated, and explicitly scoped as full read, source-control read, public demo issue read, documentation read, or metadata-only. Credentialed sandbox checks can send configured headers but must redact secrets from reports. Customer-owned demo checks should use the same harness and explicit environment configuration. Live write probes remain disabled unless a disposable target, cleanup policy, and approval model are introduced.

## Generated Contract Coverage

Every Orval-assisted provider target must have:

- a focused OpenAPI source file
- a generated client/DTO file
- Infrastructure adapter usage
- architecture leak guards

GraphQL providers use typed Infrastructure documents and inventory tests instead of Orval. Generated DTOs and provider query types must not leak into Domain, Application, PublicAPI, or UI.

Generated OpenAPI files are excluded from Knip unused-export findings because they intentionally expose DTO/helper surfaces ahead of full adapter usage; provider inventory and contract tests remain the source of truth for generated-client drift.

## PublicAPI / CQRS / Mediator Coverage

Every PublicAPI command/query/event object must have typed message classes. Commands and queries must be registered in the app composition root through the mediator. Events must remain typed and serializable, with handler/publisher coverage where the product behavior depends on them.

## Integration Lane Coverage

Integration tests cover meaningful production seams without reaching live third-party services by default. They should prove plugin bridge to mediator, shared contracts to API router, provider adapter through composition, storage/repository wiring, and safe external-boundary behavior with mocked Figma or network edges.

The dedicated `test:integration` lane keeps these checks visible without mixing them into narrow unit, provider-contract, runtime, or browser E2E suites. Live-provider tests remain opt-in and credential-gated; deterministic integration specs should use official-ish fixtures or mocked fetch responses.

## Architecture Boundary Coverage

Architecture tests and dependency checks enforce Clean Architecture direction, cross-slice isolation, generated DTO containment, and Effect boundary policy. Domain code should stay pure, Application should depend on ports, and Infrastructure should own provider details.

## UI Coverage

UI tests cover panel behavior, loading and error states, stale/degraded states, TanStack Query option factories, accessibility, visual-state regression, and browser E2E for the plugin UI surface.

## Designer/HCI Governance

The designer/HCI lane turns the `docs/designer-hci-knowledge-base.md` Completeness Matrix into repo evidence. Every major dimension in that matrix must map to concrete docs, source, or tests so the knowledge base stays operational instead of decorative.

Governed dimensions include platform fit, designer mental model, workflow and information architecture, visual hierarchy, typography and legibility, responsiveness, accessibility, content design, forms/settings/diagnostics, data visualization and status, trust/privacy/security UX, ethical choice architecture, perceived performance, resilience, collaboration and handoff, research validation, and design-system governance.

The UI rubric lane is `pnpm test:ui-rubric`. It requires every workflow view and shared UI surface to carry 5/5 evidence metadata for Figma runtime, accessibility, provider sandbox, visual polish, and workflow comprehension. Deterministic tests cover the automatable floor; real Figma import, assistive-technology review, credentialed provider sandbox checks, final visual review, and pilot walkthroughs remain explicit manual or opt-in evidence gates.

When a new knowledge-base dimension is added, `tests/meta/designer-hci-governance.test.ts` should fail until the dimension has meaningful repo evidence and a testing or manual-verification lane.

## Workflow Map Governance

The workflow map lane turns the plugin's visible handoff flow into an auditable product graph. `src/app/workflows/WorkflowMap.ts` owns workflow steps, entry conditions, user actions, system actions, required provider capabilities, success states, error states, exit transitions, and test evidence. `src/app/workflows/WorkflowAudit.ts` checks for dead-end flows, hidden provider capabilities, write actions without pending/success/failure/recovery states, missing error recovery, invalid transitions, and backend-assisted actions that are not marked honestly.

The Research-Backed Rubric in `src/app/workflows/WorkflowAuditRubric.ts` scores workflow risks that can be expressed deterministically, including system status, recognition over recall, progressive disclosure, error prevention, provider capabilities, security/privacy/trust, backend honesty, and test evidence traceability. The checked-in report in `docs/workflows/workflow-audit-report.md` records automated findings plus manual prompts for cognitive walkthrough, accessibility, motor effort, and FMEA review.

The shell navigation should derive labels and next actions from the workflow map. UI alignment tests should fail if the visible workflow drifts from the audited graph. Backend-assisted workflow claims must remain explicit so plugin-local behavior does not imply autonomous sync, tenant storage, OAuth custody, or webhook handling without the backend surface to support it.

## Engineering Doctrine Governance

The engineering doctrine lane turns the durable guidance from Ardalis, Uncle Bob, Kent Beck, Martin Fowler, and related specialist lenses into a small operating reference. `docs/engineering-doctrine.md` must keep an explicit split between Automate These and Review These so principles become tests where possible without pretending every design judgment is mechanically testable.

The Engineering Value Gate is the doctrine lane's lightweight pre-check. Before a new abstraction, dependency, provider, test lane, workflow rule, or governance requirement becomes mandatory, it should show how it makes the product easier to use, reduces real risk, deepens provider implementation, makes future change cheaper, or removes ambiguity for engineers.

The Bulletproofing Scoreboard in `docs/bulletproofing-scoreboard.md` applies that gate to the ten cross-cutting hardening areas: product workflow clarity, architecture value, provider honesty, real Figma runtime evidence, security/trust, designer-native UI, performance, dependency discipline, backend boundary honesty, and release evidence. It keeps each area tied to current evidence, weakness/risk, next TDD package, owner lane, verification lane, and manual/backend/provider evidence.

The Bulletproofing TDD Work Packages in `docs/bulletproofing-work-packages.md` rank the next implementation packages from the scoreboard and subagent assessments. Each package must name the first red test, implementation target, verification lane, evidence still required, and stop condition before code changes begin.

The Doctrine Pass Playbook in `docs/doctrine-pass-playbook.md` defines how to apply that doctrine against production code in TDD fashion. It must keep the pass lifecycle, pass types, evidence ledger, stop conditions, and delegation rules explicit so doctrine-driven improvement stays evidence-backed instead of philosophical.

When a new architecture, product, integration, or UI heuristic becomes part of FigOps practice, either add concrete test evidence or record it as a review/manual-verification prompt in the doctrine. This keeps the doctrine useful during TDD passes, refactors, and release reviews.

## Mutation Quality Governance

Stryker mutation testing is the quality backstop for high-risk pure logic and boundary helpers. The governed mutation lane must keep explicit `high`, `low`, and `break` thresholds, use per-test coverage analysis, and mutate critical files such as sanitization, cache persistence, AppError redaction, provider profiles, visual diffing, and Design AST logic.

## Coverage Threshold Governance

Vitest V8 coverage must keep explicit thresholds for lines, functions, branches, and statements. Coverage should include `src/**/*.{ts,tsx}` and should avoid casual exclusions of production behavior. Threshold changes should be intentional and reviewed.

## Accessibility Lane Governance

The UI lane must keep both static accessibility checks and behavioral accessibility tests. Static coverage comes from `jsx-a11y` linting. Runtime panel coverage should use `jest-axe` where practical and should continue testing keyboard-visible controls, labels, disabled states, live-region feedback, and error presentation.

## Cross-Browser/Device E2E Matrix

Playwright E2E should cover a small but meaningful matrix: Chromium desktop, Firefox desktop, WebKit desktop, and at least one mobile viewport such as mobile Chromium. The matrix is not a replacement for manual Figma import, but it catches browser/device regressions in the plugin UI harness.

## Figma Runtime Coverage

Runtime tests cover the plugin sandbox entrypoint, `showUI`, plugin bridge messages, Dev Mode codegen registration, `clientStorage`, node plugin data, and manifest/network-domain constraints.

`test:runtime` also includes a fixture-backed Figma import preflight test so release packaging failures are caught before a tester opens Figma Desktop.

## Security Coverage

Security tests cover OWASP-applicable risks, malicious provider payloads, URL trust policy, sanitizer behavior, payload caps, secret redaction, unsafe markdown/HTML, and provider error handling. Backend-required controls are documented separately.

Supply-chain security includes pnpm policy tests, OSV wrapper coverage, and a guarded Socket wrapper. `security:socket` must stay opt-in and outside `verify:full` unless the team explicitly accepts scan-quota consumption in CI.

## Dependency Update Governance

The dependency update lane keeps package freshness work evidence-backed instead of opportunistic. `pnpm dependency:check` is a deterministic local audit that runs `node scripts/check-dependency-updates.mjs --workspace`, verifies the Exact Pin Policy across root, API, and contracts package manifests, checks exact `pnpm dlx` tool pins, classifies supplied or live update candidates, and maps each candidate to a Breaking-Change Review, Documented Feature Review, Targeted Regression Review, or TDD Adoption Decision.

The default lane does not query package registries. Live Update Discovery is explicit through `node scripts/check-dependency-updates.mjs --live`, while deterministic review fixtures can use `--outdated-file`. Non-security upgrades keep the 24-Hour Rule so new releases are not adopted before there is minimal field signal unless security, compatibility, or customer-blocking work requires it.

## Resilience Coverage

Resilience tests cover the local outbox, retry/replay, stale-while-revalidate provider cache, degraded provider health, offline-ish last-known data, audit timeline, handoff history, fuzzing, and chaos-style corrupt input handling.

## Data Migration/Versioning Coverage

Every persisted local shape should carry an explicit schema version where it matters. Tests should cover current schema version reads/writes, malformed stored values, legacy or missing version data, and safe recovery for `clientStorage`, node plugin data, outbox entries, cache entries, audit rows, and handoff history.

## Concurrency/Race Behavior Coverage

Concurrency tests should cover deduplication, request coalescing, stale-while-revalidate refresh races, query invalidation, mediator event fan-out, retry/replay state transitions, and UI behavior under simultaneous reads or writes. The point is to prevent repeated providers calls, lost updates, or flickering stale state as features grow.

## Performance Coverage

Performance tests track p50, p95, p99, and max latency for layer-level and workflow-level hot paths. Timing-sensitive specs stay in the dedicated performance lane, outside the default behavioral suite.

Governance requires the dedicated `test:performance` script, tail-latency budget helpers, ranked Markdown/JSON performance reports, p50/p95/p99 budget assertions, and inclusion in `verify:full` so performance remains a first-class verification lane. The runtime measurement and optimization runbook is `docs/performance-engineering.md`, and `tests/performance/performanceCoverageManifest.ts` maps `smallest-units`, layer, workflow, `end-to-end`, backend, system load, UI, infrastructure, and reporting evidence.

TypeScript compiler performance is tracked separately from runtime hot paths. `typecheck:diagnostics` runs cold `tsc --extendedDiagnostics` and budgets file count, type count, type instantiations, memory, check time, and total time. It also scans source for ranked complexity hints such as recursive generated DTO wrappers, repeated schema-derived types, large `as const satisfies` catalogs, and generated OpenAPI imports. `typecheck:diagnostics:all` runs the same cold diagnostics across the root, API, and contracts projects so compiler cost can be localized by lane. These guards exist specifically to catch refactors that create too many module boundaries, runaway generic/type-level work, or broad imports from generated provider DTOs. The lane has hard failure budgets, tighter warning budgets, and per-target tracked baselines in `scripts/typescript-diagnostics-baseline.json`; baseline regressions fail even when the hard ceiling has not been reached. If this lane fails after a file split, prefer simplifying imports, removing barrel/re-export chains, reducing generated type reach, or recombining files that no longer have clear responsibility boundaries. The operational runbook is `docs/typescript-performance.md`.

## Backend-Only Todo Governance

Backend-only tests document future work that cannot honestly be implemented in a Figma-plugin-only architecture: OAuth custody, scheduled sync, shared tenant state, provider-specific webhook signature verification/replay protection, centralized audit, tenant policy, backend-assisted diagnostics, and production HA/SLA. The current Cloudflare scaffold may expose normalized webhook intake and queued-job routes, but provider-native security, scheduling, and tenant operations stay backend-release work until deployed bindings and provider secrets exist.

## Backend Scaffold Governance

The backend scaffold is governed separately from backend-only todo tests. `apps/api` must keep a small Worker-compatible boundary for future Cloudflare deployment, and `packages/contracts` must stay browser-safe so the plugin and backend share DTOs, route constants, safe envelopes, and validation logic without sharing implementation code.

The scaffold lane requires focused API router tests, Application use-case tests, shared-contract validation tests, Cloudflare storage/queue adapter tests, `wrangler.toml`, and root scripts for `test:api`, `api:typecheck`, and `contracts:typecheck`. The Worker route set should stay explicit for health, OAuth start/callback, plugin sessions, handoff sync, usage events, provider webhook intake, backend job status polling, realtime session delegation, and project creation. KV/D1/R2/Queue bindings must remain behind Infrastructure ports, and routes that need secrets, storage, queues, or realtime hubs must fail explicitly when deployment bindings are absent. Wrangler should remain explicit-on-use unless build-script approvals for its native dependencies are intentionally reviewed.

The production-grade backend scaffold also requires boundary hardening evidence: correlation IDs on responses and error envelopes, payload-size caps before JSON parsing, rate-limit behavior before use cases run, redacted observability records, a D1 migration contract for persisted tables, Worker entrypoint tests with Cloudflare-shaped bindings, plugin-to-backend client integration tests, webhook-secret rejection tests, queue/job persistence tests, polling/realtime contract tests, backend p50/p95/p99 performance budgets, and backend p50/p95/p99 reporting. `test:backend` composes the focused local backend checks. Deployed Worker smoke tests, real OAuth, provider-specific webhook signature verification, tenant observability, and production HA/SLA remain opt-in or backend-release gates until real deployment infrastructure exists.

## Release/Package Smoke Coverage

Release smoke tests and scripts must keep the packaged plugin inspectable: `dist/manifest.json`, `dist/plugin.js`, `dist/ui.html`, manifest network domains, generated files, copied UI shell behavior, and the `figma:preflight` post-build gate. Generated OpenAPI clients should stay synchronized with Orval inventory tests.

## Privacy/Compliance Coverage

Privacy tests and docs must keep local-only storage, secret redaction, audit redaction, data minimization, retention/deletion todos, and backend-only tenant/compliance boundaries visible. Provider work items can contain business-sensitive content, so diagnostics and UI feedback should avoid leaking tokens, credentials, or raw provider payloads.

## Manual Verification Governance

Manual Figma verification remains a governed lane because automated tests cannot import the plugin into a real Figma Desktop runtime. The manual checklist must cover Figma Desktop import, `dist/manifest.json`, Settings/Tasks/Code/Compare/QA panel boot, `figma.clientStorage` persistence, Dev Mode codegen, provider diagnostics, and enterprise manifest-domain caveats.

## Deferred Testing Roadmap

`docs/deferred-testing-roadmap.md` records partially covered or non-local test types such as external DAST, penetration testing, deployed load/stress/spike/soak/scalability, real Figma Desktop/Web import, cross-OS compatibility, live-provider sandboxes, A/B experimentation, production DR/HA, and moderated usability research. Each deferred item must name runnable local evidence, a deferred todo, an activation trigger, and future evidence before it can be promoted.

## Tooling/Verification Coverage

The package scripts keep verification runnable in focused lanes and full lanes:

- `typecheck`
- `typecheck:diagnostics`
- `typecheck:diagnostics:all`
- `lint`
- `lint:architecture`
- `lint:dependencies`
- `analyze:knip`
- `react:doctor`
- `security:osv`
- `security:socket`
- `dependency:check`
- `test`
- `test:coverage`
- `test:governance`
- `test:integration`
- `test:performance`
- `test:e2e`
- `test:dast`
- `test:provider-live:public`
- `test:provider-live:sandbox`
- `test:select-lanes`
- `test:providers`
- `test:runtime`
- `test:ui-rubric`
- `test:visual-regression`
- `docs:links`
- `docs:links:live`
- `release:evidence`
- `figma:preflight`
- `test:api`
- `api:typecheck`
- `contracts:typecheck`
- `verify:fast`
- `verify:providers`
- `verify:full`
- `verify:ci`

The governance test should fail when a new architectural surface is added without the corresponding catalog, test lane, or explicit exception.

## Test Harness Manifest

`tests/meta/test-harness-manifest.ts` is the hierarchy catalog for runnable verification lanes. It records each lane's package script, command, runner, purpose, environment, cost, cadence, deterministic status, requiresNetwork status, requiresCredentials status, and owned roots. This keeps the harness organized by intent even when the physical `tests/` tree contains both slice-specific tests and cross-cutting quality lanes.

The manifest uses cadence to separate inner-loop checks from pre-push, full-CI, release, and opt-in-live work. Live provider checks and quota-sensitive scanners must remain outside default `test` and `verify:full` unless the team intentionally changes that policy. This is especially important for credentialed providers and Socket usage because those checks may require network access, customer-owned credentials, or paid/free quota.

The default Vitest config remains jsdom-focused for UI, runtime bridge, and mixed local behavior. Non-DOM Vitest lanes use the Node Vitest config, `vitest.config.node.ts`, so API, provider, contract, integration, and governance checks avoid unnecessary browser simulation. UI, runtime bridge, visual-regression, performance, E2E, and coverage lanes keep the jsdom/browser paths where those environments matter.

The manifest also defines each verification suite so `verify:fast`, `verify:providers`, `verify:full`, and `verify:ci` are validated against package scripts. A verification suite should name the lanes it intentionally composes and should not silently pull in opt-in-live or quota-sensitive checks.

Release-facing manifest lanes can also declare `releaseProfile` and `disallowedProfiles`. The `figma-preflight` lane is bound to the default `release` profile and explicitly disallows `internal-wildcard-pilot` in package scripts, `verify:full`, and release evidence commands. The internal wildcard profile exists only for controlled internal manifest-domain experiments and must not be used for external pilots, public release, or release evidence.

When a new lane is added, update the manifest, package script, and docs together. When an existing lane changes command, runner, environment, cost, deterministic behavior, network needs, credential requirements, or verification suite membership, the manifest should change in the same commit so governance remains accurate.

## Test Evidence Registry

`docs/test-evidence-registry.md` is the research/source-backed traceability layer for the harness. It maps every major test lane to source material, source quality tier, last-reviewed date, applicability note, concrete test evidence, manual evidence, and test-data provenance.

The registry should cite checked-in URLs instead of relying on live MCP servers or browser state. MCP references are useful during review, but CI governance must stay deterministic. If a test encodes a platform rule, security standard, accessibility standard, provider contract, HCI heuristic, performance policy, or architecture constraint, the rule should be traceable through the registry or one of the specialized docs it references.

When a new test lane or major policy is added, update the evidence registry with source quality, freshness, applicability, conflict handling, and evidence paths before treating the test as enterprise-grade.

## ADR-Backed Exceptions

Governance exceptions must be ADR-backed exceptions when they affect architecture, security, provider support, release claims, generated artifacts, live testing, or agent delegation. A small local exception can live in the relevant test map, but it should cite a doc or ADR when it becomes persistent policy.

Current ADR anchors:

- `docs/adr/0001-testing-governance-harness.md`
- `docs/adr/0002-agentic-delegation-model.md`

Both governance ADRs currently have `Status: Accepted`. The first ADR records the test harness manifest, test evidence registry, source-test obligations, and ADR-backed exceptions policy.

## Flake And Slow-Test Policy

Flaky tests are product risk, not normal maintenance noise. A quarantine requires an ADR or linked issue, a named owner, a removal condition, and a replacement evidence path. Do not mark flaky tests as skipped without preserving the behavior requirement somewhere else.

Slow tests should stay in the correct lane. A slow lane budget should be explicit for default, governance, provider, runtime, performance, E2E, and live-provider checks. If a lane exceeds its budget, first split by environment or concern before weakening assertions.

## Docs Freshness Enforcement

Docs Freshness Enforcement is handled by `tests/docs/test-evidence-registry.test.ts`. The evidence registry stores `Last Reviewed` dates for lane-level source material. When dates become stale, update the source review, applicability note, and any affected tests or docs.

## Link Drift Checking

Link Drift Checking is opt-in by default. `pnpm docs:links` extracts links without network access. `pnpm docs:links:live` performs an opt-in live link check and should be used during release preparation or source-review passes, not as a normal inner-loop test.

## Release Evidence Ledger

The Release Evidence Ledger records command, timestamp, pass/fail, manual item, and deferred item evidence for pilot or release. Use `pnpm release:evidence` to generate a planned ledger, then fill it with actual command results and manual verification status.

## Agentic Governance

Agent-facing work is governed through:

- `docs/agent-playbook.md`
- `docs/agentic-operating-model.md`
- `docs/agent-safety-policy.md`
- `tests/meta/agentic-governance.test.ts`
- `tests/meta/agentic-scripts.test.ts`

The agent hierarchy is useful only when it produces bounded work and roll-up evidence. Recursive spawning is disabled unless an explicit spawn budget, area of responsibility, termination condition, and final integration plan are defined.
