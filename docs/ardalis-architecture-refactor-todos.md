# Ardalis Architecture Refactor Todos

This checklist turns the Ardalis-style Clean Architecture review into concrete, test-first refactor work. It is not a rewrite plan. Each item should move through Red, Green, Refactor and stay small enough to verify without broad churn.

## Operating Rule

- Red: add a focused failing test, architecture guard, or todo test that names the missing behavior or boundary.
- Green: implement the smallest production change that satisfies that test.
- Refactor: remove duplication, improve naming, or move behavior inward only after the behavior is protected.
- Subagent-safe ownership: split work by disjoint files or slices; no worker should edit the same PublicAPI, Domain, UI panel, or app composition file in the same pass.

## Domain Model Richness

- [x] Identify aggregate candidates for `Handoff`, `ProviderConnection`, `OutboxEntry`, `ComponentMap`, and `VisualBaseline`.
- [x] Move invariant-preserving behavior from procedural handlers/read-model builders into the owning Domain object or factory where the rule truly belongs. Started with `VisualBaseline` rejection reasons and approval decisions.
- [x] Add tests that call behavior on the Domain model directly instead of only testing Application handlers.
- [x] Keep simple deterministic helpers as functions when an entity/aggregate would add ceremony without behavior.
- [x] Continue the richness pass aggregate-by-aggregate for `Handoff`, `ProviderConnection`, `OutboxEntry`, and `ComponentMap`; do not force entity classes where pure functions remain clearer.

### Domain Richness Findings

- `OutboxEntry`, `HandoffLifecycle`, `VisualBaseline`, and `ComponentMap` now own the rules that matter: invariants, normalization, bounded summaries, status decisions, and comparison behavior.
- `ProviderConnection` and `TrackedItem` remain discriminated data/port shapes on purpose. They are cross-provider contracts and read models; adding entity classes before stronger invariants emerge would add ceremony without improving the model.

## Domain Events

- [x] Separate domain events from mediator/application integration events.
- [x] Add small Domain-level event records only when a Domain state transition has meaning independent of UI/provider routing.
- [x] Test that Domain behavior records or returns the event at the same time it enforces the invariant.
- [x] Dispatch `VisualBaselineApprovalDecided` from the Application layer after persistence.
- [x] Map Domain events to mediator events in Application only when another slice needs to react.

### Domain Event Findings

- `VisualBaselineApprovalDecided` is a Domain event emitted by the visual-baseline decision and published by the Application handler after persistence.
- No mediator-level visual-baseline integration event is currently registered because no other slice consumes that decision yet. Add that mapping only when Task Management, audit, or documentation workflows need to react.

## PublicAPI Contract Stability

- [x] Audit `PublicAPI/messages.ts` files for leaked Application read models or internal Domain types.
- [x] Add contract tests that PublicAPI messages expose stable serializable DTOs and do not import generated DTOs, Infrastructure types, or accidental Application internals.
- [x] Extract PublicAPI-owned DTOs only for high-churn or cross-slice contracts; avoid renaming every local type just for purity.
- [x] Keep generated OpenAPI/GraphQL DTOs inside Infrastructure adapters.

## Shared Kernel Boundaries

- [x] Classify `src/core` packages as shared domain kernel, application support, infrastructure support, platform metadata, security, plugin bridge, or UI support.
- [x] Add architecture tests that prevent core UI helpers from importing modules and prevent core domain helpers from importing UI/HTTP/provider transport code.
- [x] Move code into `src/core` only after repeated equivalent logic appears 3-4 times and the extraction has focused tests.
- [x] Keep shared-kernel APIs small enough that one slice cannot accidentally depend on another slice's policy.
- [x] Move generic rich-text sanitization to `src/core/security` so UI no longer imports task Domain security logic.

## App Composition Imports

- [x] Add a governance test that prevents production app code from importing broad module root barrels.
- [x] Refactor `src/app` composition to import explicit PublicAPI, Application, Infrastructure, Domain, or UI layer paths.
- [x] Keep module root barrels from becoming a convenience path for production dependencies. Tests may still import barrels while focused test fixtures are being migrated.

## Use Case Thickness

- [x] Review handlers for thin wrappers that only forward to one dependency and do not encode a use case.
- [x] Keep meaningful use cases in Application when they orchestrate multiple ports, publish events, enforce authorization/policy, or shape read models. `ApproveVisualBaselineHandler` now enforces the Domain decision path, persists, then publishes Domain events.
- [x] Inline or simplify handlers that exist only to satisfy the folder structure.
- [x] Add Application tests for orchestration boundaries and Domain tests for pure business rules.
- [x] Add Uncle Bob clean-code governance for app composition function size; see `docs/uncle-bob-clean-code-pass.md`.
- [x] Add Uncle Bob clean-code governance for plugin bridge and workflow shell entrypoint size.

### Use Case Thickness Findings

- Existing thin handlers are retained when they are explicit CQRS/mediator endpoints, validate a value object, shape a read model, publish events, or isolate a port.
- The app composition no longer hides handler dependencies behind root barrels, so thin endpoints are easier to review without collapsing meaningful Application boundaries.
- `registerTaskComposition` is now split by cohesive use-case registration group so task composition changes are less likely to collide across local sync, task writes, source control, canvas linking, and Visual QA integration.
- `FigOpsPluginBridgeValidation` is now a boundary orchestrator with message-family validators, and `WorkflowShell` delegates home, sync, stepper, and chrome controls to cohesive UI modules.

## Provider Depth Honesty

- [x] Keep provider catalog depth separate from implemented adapter depth.
- [x] Add/keep tests that unsupported or shallow providers fail explicitly instead of pretending to support native comments, branches, PRs, or field writes.
- [x] Promote provider capabilities only when adapter fixture tests cover URL/header shape, DTO decoding, Domain mapping, and capability flags.
- [x] Keep backend-only provider capabilities in todo tests until a backend port exists.

## Verification Gates

- [x] Run focused tests after each Red/Green/Refactor cycle.
- [x] Run architecture boundary tests after PublicAPI, core, or cross-slice changes.
- [x] Run TypeScript and ESLint after public contract or shared-kernel edits.
- [x] Run provider/adapter tests after changing any platform capability shape.
- [x] Run performance tests when a refactor touches hot Domain logic, parsers, read-model builders, provider caches, or large UI lists.

## Delegation Plan

- PublicAPI contract stability can be delegated to a worker that only edits `src/modules/*/PublicAPI` and contract tests.
- Domain model richness and Domain events can be delegated per slice, one aggregate candidate at a time.
- Shared kernel boundaries should stay local or with one worker because cross-cutting tests can otherwise collide.
- Provider depth honesty can be delegated per provider family if each worker owns a separate adapter family and test set.
- Use case thickness should usually be handled locally or one slice at a time because Application handlers often touch composition and UI expectations.
