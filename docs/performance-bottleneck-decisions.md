# Performance Bottleneck Decisions

This ledger turns p50/p95/p99 measurements into release and refactor decisions. It is not a static benchmark trophy case. Each row names the current evidence, the current signal, the decision, and the next TDD action if the signal changes.

## Source Basis

Checked-in sources:

- `docs/performance-engineering.md`
- `docs/testing-governance.md`
- `docs/typescript-performance.md`
- `tests/performance/performanceReport.ts`
- `tests/performance/performanceCoverageManifest.ts`
- `tests/performance/workflow-performance.test.ts`
- `tests/performance/e2e-workflow-performance.test.ts`
- `scripts/write-performance-evidence.mjs`
- `tests/meta/typescript-diagnostics-script.test.ts`

External source anchors:

- RAIL model: https://web.dev/rail/
- Web Vitals: https://web.dev/articles/vitals
- React Profiler: https://react.dev/reference/react/Profiler
- Node performance APIs: https://nodejs.org/api/perf_hooks.html

Operating rule: do not raise budgets without a decision. A green budget means "currently acceptable under this evidence," not "ignore forever." A performance change should either reduce work, tighten evidence, explain a deferred backend/manual requirement, or keep the existing budget unchanged.

## Plugin boot and settings load

- **p50/p95/p99 evidence:** `tests/performance/workflow-performance.test.ts` measures `Plugin boot settings read model` with explicit p50, p95, and p99 budgets.
- **Current signal:** no reported `over-budget-tail`; watch for `low-sample-tail` if sample count drops below the stabilization floor.
- **Decision:** keep as a release watch item because it determines first usable panel feel.
- **Next TDD action:** if p95 or p99 regresses, add a focused settings repository/cache call-count test before changing storage or query behavior.
- **Verification lane:** `pnpm test:performance`.

## Provider diagnostics

- **p50/p95/p99 evidence:** `tests/performance/e2e-workflow-performance.test.ts` measures setup diagnostics inside `Composition setup/task/codegen/intake/visual QA sequence`; settings diagnostics behavior is covered by provider and UI tests.
- **Current signal:** no standalone provider-diagnostics report row yet; treat this as a `missing-budget` candidate if diagnostics become visibly slow or add live probes.
- **Decision:** acceptable for deterministic local probes; add a dedicated row before adding more credentialed provider checks.
- **Next TDD action:** add a provider diagnostics performance scenario with fake permission probes that counts provider calls and records p50/p95/p99.
- **Verification lane:** `pnpm test:performance`, `pnpm test:providers`, `pnpm test:integration`.

## Task read and source-control merge

- **p50/p95/p99 evidence:** `tests/performance/workflow-performance.test.ts` measures `Task panel read model with development feed`; integration tests cover provider/source-control merge behavior.
- **Current signal:** watch for `over-budget-tail`, N+1 provider calls, duplicate source-control reads, and cache-miss tails.
- **Decision:** optimize only when workflow evidence or integration call counts show the merge path is the bottleneck.
- **Next TDD action:** add a fake provider/source-control port test that fails on repeated reads before refactoring merge or cache behavior.
- **Verification lane:** `pnpm test:performance`, `pnpm test:integration`, `pnpm test:providers`.

## Codegen and handoff package

- **p50/p95/p99 evidence:** `tests/performance/workflow-performance.test.ts` measures `Large selection snippet generation` with a large generated artifact redaction fixture; Domain/Core performance tests cover AST and codegen mapping hot paths.
- **Current signal:** watch for `quadratic-plus-growth` when selected-node count increases, `low-sample-tail` when sample counts are too low to trust p99, and security hardening that turns every generated handoff artifact into an unmeasured formatting pass.
- **Decision:** keep codegen plugin-local while large realistic selections stay within budget; move or chunk work only when p95/p99 or scaling evidence proves it.
- **Next TDD action:** add scaling evidence to the report entry before optimizing component matching, token extraction, snippet formatting, or generated artifact redaction; preserve the leak-focused behavior in `tests/code-generation/code-generation.test.ts`.
- **Verification lane:** `pnpm test:performance`.

## Visual QA comparison

- **p50/p95/p99 evidence:** `tests/performance/workflow-performance.test.ts` measures `Visual QA snapshot comparison`; `tests/performance/e2e-workflow-performance.test.ts` includes Visual QA in the composed workflow.
- **Current signal:** watch for `quadratic-plus-growth` if image size increases and `over-budget-tail` if p99 exceeds user-visible interaction expectations.
- **Decision:** keep local deterministic comparison for current fixture sizes; chunk or defer larger comparisons behind visible progress if tail latency grows.
- **Next TDD action:** add a larger image scaling fixture with explicit p50/p95/p99 budgets before changing the diff algorithm.
- **Verification lane:** `pnpm test:performance`, `pnpm test:e2e`.

## Outbox replay and pending sync

- **p50/p95/p99 evidence:** `tests/performance/layer-performance.test.ts`, `tests/task-management/outbox-application.test.ts`, and UI tests cover bounded replay/read-model behavior; no standalone workflow report row is currently promoted.
- **Current signal:** candidate `missing-budget` for release if queued writes become a core pilot flow; watch for repeated storage serialization and replay loops.
- **Decision:** keep current evidence as behavioral plus layer-performance proof; add a workflow row before increasing outbox size or retry automation.
- **Next TDD action:** add a Pending Sync workflow performance scenario that records p50/p95/p99 for read-model build plus retry/discard feedback.
- **Verification lane:** `pnpm test:performance`, `pnpm test:e2e`, `pnpm test:governance`.

## Backend API routes

- **p50/p95/p99 evidence:** `tests/performance/backend-performance.test.ts` and backend integration tests measure local Worker-style route behavior.
- **Current signal:** local backend route evidence is useful, but deployed load, soak, failover, and regional latency are not proven.
- **Decision:** keep backend claims scoped to scaffold/local until deployed Worker evidence exists.
- **Next TDD action:** before promoting backend production claims, add deployed-smoke or backend-release evidence rows plus p50/p95/p99 route budgets for the actual Worker environment.
- **Verification lane:** `pnpm test:performance`, `pnpm test:backend`, `pnpm test:integration`.

## Large-list UI rendering

- **p50/p95/p99 evidence:** `tests/performance/ui-performance.test.tsx`, `tests/performance/hot-path-performance.test.tsx`, and `tests/performance/performanceReport.ts` track render evidence and `full-list-render`.
- **Current signal:** `full-list-render` is the primary UI bottleneck signal; p50 can look fine while p95/p99 suffers from oversized lists.
- **Decision:** require virtualization or bounded rendering before making large provider/task/audit/result lists primary UI surfaces.
- **Next TDD action:** add render evidence with total items, rendered items, and a rendered-item budget before introducing a large list or table.
- **Verification lane:** `pnpm test:performance`, `pnpm test:e2e`.

## TypeScript diagnostics

- **p50/p95/p99 evidence:** TypeScript diagnostics are tracked separately from runtime p50/p95/p99 because the compiler emits file/type/instantiation/memory/check-time metrics instead of user-latency percentiles.
- **Current signal:** warning budgets and baseline regressions are the useful early signals; hard budgets only catch severe compiler bloat.
- **Decision:** do not split or generate more files only because the architecture allows it. Use diagnostics to decide when to simplify imports, reduce generated DTO reach, or recombine files.
- **Next TDD action:** run `pnpm typecheck:diagnostics` and update hotspot tests before large refactors, TypeScript upgrades, Orval/gql.tada changes, or generated API expansion.
- **Verification lane:** `pnpm typecheck:diagnostics`, `pnpm typecheck:diagnostics:all`.

## Report Signals And Actions

| Signal | Meaning | Default action |
| --- | --- | --- |
| `over-budget-tail` | p50, p95, or p99 exceeded an explicit budget. | Reduce work, batch/cache, split the workflow, or defer backend-suitable work; do not raise budgets without a decision. |
| `missing-budget` | A performance scenario has metrics without explicit p50/p95/p99 budgets. | Add a budget before release or explicitly defer the scenario with a reason. |
| `quadratic-plus-growth` | p95 grew at O(n^2)+ pace compared with fixture-size growth. | Fix algorithm/data shape before adding memoization or raising budgets. |
| `full-list-render` | UI rendered most rows or exceeded the rendered-item budget. | Add virtualization, pagination, progressive disclosure, or a narrower read model. |
| `low-sample-tail` | Sample count is too low for stable p50/p95/p99 evidence. | Increase samples or mark the row as smoke-only with a separate stable performance lane. |

## Release Review Rule

Performance report provenance is the release-facing check that the latest
performance artifacts actually exist. Before a pilot or release, run
`pnpm test:performance`, then run `pnpm performance:evidence` and write
`reports/performance-evidence.md` for review. The evidence gate records hashes,
sizes, timestamps, entry counts, and highest bottleneck scores for the governed
`reports/performance/*.md` and `reports/performance/*.json` pairs.

Before a pilot or release, review `reports/performance-evidence.md` and the latest
`reports/performance/*.md` and `reports/performance/*.json` artifacts. The release
review should start with the highest bottleneck score, then p99, then p95, then
p50. If the slowest user-visible row is green but trending worse, record the
decision here or add a focused red test before refactoring.
