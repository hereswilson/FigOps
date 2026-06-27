# Performance Engineering

This runbook explains how FigOps measures, finds, and improves runtime performance. It covers code execution and user workflows. TypeScript compiler performance is tracked separately in `docs/typescript-performance.md`.

## Commands

- `pnpm test:performance`: runs deterministic performance tests for layer hot paths, user workflows, backend routes, system load patterns, and ranked reports.
- `pnpm performance:evidence`: verifies that the required Markdown/JSON performance report pairs exist and records report hashes, sizes, timestamps, freshness, entry counts, and highest bottleneck scores in `reports/performance-evidence.md` when run with `--write`.
- `pnpm test:integration`: use when a performance issue depends on a production seam such as provider composition, plugin bridge wiring, or backend contract routing.
- `pnpm test:e2e`: use when a performance issue depends on browser behavior, UI interaction, or viewport flow.

## Metrics

- **p50:** normal-case feel. Use it to understand what most interactions feel like.
- **p95:** tail behavior for large selections, slow cache paths, bigger provider payloads, or heavier UI states.
- **p99:** worst practical tail behavior. Use this to catch rare but user-visible stalls.
- **max:** worst observed sample. Use as a debugging clue, not the only budget.

Avoid average-only performance claims. A workflow can have a good average and still feel broken when p50, p95, or p99 is high.

## User Workflows First

Measure complete workflows before optimizing isolated helpers:

- plugin boot
- settings load
- task read/merge
- provider diagnostics
- codegen
- visual QA comparison
- outbox replay
- backend API routes
- local load/spike/recovery patterns

Workflow reports should name the operation, sample count, p50, p95, p99, max, budget status, bottleneck score, bottleneck signals, and notes about likely causes. The release-facing decision ledger is `docs/performance-bottleneck-decisions.md`; update it when a workflow becomes a new bottleneck, when a budget is raised, or when a backend/manual deferral is used to explain performance risk.

Performance report provenance is separate from the measurements themselves. After
`pnpm test:performance`, run `pnpm performance:evidence` before release review so
missing or stale report artifacts are visible instead of silently skipped. Strict
evidence rejects stale performance report evidence when the newest source input
under `src`, `apps`, `packages`, `tests/performance`, performance evidence
scripts, package files, or Vitest configuration is newer than the Markdown/JSON
report pair. Use `--source-root` when checking a generated package or fixture
outside the current workspace root.

## Layer Performance Lanes

Governed scopes: `smallest-units`, `domain-core`, `application`, `infrastructure-provider`, `ui`, `backend`, `system`, `workflow`, `end-to-end`, and `reporting`.

- **smallest-units:** deterministic helper-level measurements such as percentile math, sampling helpers, and report formatting.
- **domain-core:** pure Domain and Core logic that should scale predictably with fixture size.
- **Domain:** pure hot logic with large deterministic fixtures. Examples: visual diffing, AST construction, rich-text sanitization, design-token extraction, codegen mapping.
- **Application:** orchestration efficiency. Check bounded work, provider call counts, mediator fan-out, batching, deduplication, and N+1 prevention.
- **infrastructure-provider:** external-boundary cost. Check cache hit/miss, stale-while-revalidate, pagination, payload caps, serialization, transport retries, and provider normalization.
- **Infrastructure:** provider, cache, transport, storage, and generated-contract boundaries.
- **UI:** perceived responsiveness. Check render count, list virtualization, loading/degraded states, layout stability, and slow interaction paths.
- **Backend:** route latency, payload limits, rate-limit path, D1/KV/R2 adapter shape, correlation IDs, and Worker-compatible request handling.
- **system:** synthetic local load, spike, stress, and recovery-style patterns across API seams. Deployed load, soak, scalability, and failover drills need deployed infrastructure.
- **workflow:** user-visible plugin flows measured as complete operations.
- **end-to-end:** browser and workflow-level checks for user-facing flows.
- **reporting:** ranked Markdown/JSON reports that turn measurements into bottleneck decisions.

The governed coverage map lives in `tests/performance/performanceCoverageManifest.ts`.

## Automatic Bottleneck Signals

`tests/performance/performanceReport.ts` derives report signals through `derivePerformanceBottleneckSignals` so additions to the performance lane expose likely bottlenecks before a human sorts every timing row by hand.

- `quadratic-plus-growth`: scaling evidence shows p95 growing at O(n^2)+ pace compared with fixture size growth.
- `full-list-render`: UI render evidence shows a large list rendering most rows or exceeding its rendered-row budget.
- `low-sample-tail`: the sample count is below the default stabilization floor for p50/p95/p99 evidence.
- `missing-budget`: a scenario is recorded without explicit p50/p95/p99 budgets.
- `over-budget-tail`: p50, p95, or p99 exceeds the explicit budget.

The Markdown and JSON reports include a `Bottleneck score` and signal list. When a performance spec exercises a suspected O(n^2)+ path, pass scaling evidence with baseline/target input sizes and baseline/target p95 values. When a UI spec covers repeated full-list rendering risk, pass render evidence with total items, rendered items, and any expected rendered-item budget.

## Finding Problem Areas

Use three passes:

1. **top-down:** run workflow performance reports, sort by p95 and p99, and start with the slowest user-visible operation.
2. **bottom-up:** profile known hot paths such as parsing, mapping, rich text, sanitization, diffing, provider normalization, cache serialization, and large-list rendering.
3. **differential:** compare before and after a change. A green budget with worse p50, p95, or p99 is still a signal, especially when the bottleneck score changes.

Do not optimize a helper just because it looks complex. Confirm that it appears in a slow workflow, a hot-path report, or a profiler trace.

## Preferred Optimization Order

Use this order before weakening budgets:

1. Improve algorithm or data shape.
2. Remove N+1 provider, storage, mediator, or query calls.
3. Cache, batch, or coalesce work where correctness allows.
4. Use stale-while-revalidate for read paths that can safely show last-known data.
5. Reduce payload size, repeated parsing, and unnecessary serialization.
6. Move long work off immediate UI paths, split it into chunks, or defer it behind visible progress.
7. Virtualize large lists and tables.
8. Memoize only after measuring render or computation cost.
9. Move infrastructure-only or backend-suitable work out of plugin-local UI paths when a backend exists.

## Profiling Tools

- **Chrome DevTools:** browser timeline, long tasks, layout shifts, network waterfalls, and memory.
- **React Profiler:** React render duration, commit cost, and repeated rendering.
- **Playwright traces:** browser-level interaction traces when E2E behavior is the problem.
- **Node `perf_hooks`:** deterministic measurements for Node scripts, backend route tests, and benchmark-style helpers.

Profiler output should be used to select a focused TDD target: add a failing budget, call-count guard, report assertion, or regression fixture before refactoring.

## Budget Policy

Performance budgets should be stable enough for CI and specific enough to catch regressions. Avoid brittle machine-specific millisecond assertions in broad behavioral tests. Put timing-sensitive assertions in `tests/performance`.

Budget failures should usually result in one of these actions:

- reduce work
- narrow payloads
- add batching or deduplication
- add cache or stale-while-revalidate
- virtualize UI
- split a workflow into visible progress states
- document an explicit deferred backend requirement

## Source Links

- RAIL model: https://web.dev/rail/
- Web Vitals: https://web.dev/articles/vitals
- React Profiler: https://react.dev/reference/react/Profiler
- Node performance APIs: https://nodejs.org/api/perf_hooks.html
