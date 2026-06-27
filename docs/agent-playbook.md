# Agent Playbook

This playbook is the cold-start guide for agents working in FigOps.

## Read Order

1. `docs/testing-governance.md`
2. `docs/test-evidence-registry.md`
3. `docs/agentic-operating-model.md`
4. `docs/agent-safety-policy.md`
5. `docs/engineering-doctrine.md`
6. `docs/enterprise-hardening-tdd-checklist.md`
7. Relevant slice docs, tests, and source files

## Context Map

- App composition: `src/app`
- Core/shared kernel: `src/core`
- Feature slices: `src/modules`
- Backend scaffold: `apps/api`
- Shared plugin/backend contracts: `packages/contracts`
- Provider catalog and samples: `src/core/platform`
- Provider adapter tests: `tests/provider-contracts`, `tests/provider-adapters`, `tests/platform`
- Governance tests: `tests/meta`, `tests/docs`
- Runtime and Figma packaging: `tests/app`, `scripts/figma-import-preflight.mjs`, `manifest.json`
- UI workflow tests: `tests/ui`, `tests/e2e`
- Performance reports and budgets: `tests/performance`

## Task Execution Protocol

1. Clarify scope only when needed.
2. Inspect existing source, tests, docs, and harness manifest.
3. Pick the smallest meaningful red test.
4. Implement the smallest useful change.
5. Refactor only after behavior is green.
6. Run focused verification first.
7. Run governance when docs, tests, source-test obligations, or harness policy changed.
8. Summarize changed files, tests run, failures, deferred items, and unsupported claims avoided.

## Change-To-Test Selection

Use `pnpm test:select-lanes -- --files <paths>` or `pnpm test:select-lanes` for changed files. Treat the output as a recommendation, then add judgment:

- Domain change: domain tests plus governance if new files appear.
- Application handler/use case: application tests plus integration where orchestration changed.
- Infrastructure/provider adapter: provider/contract/integration tests.
- Backend, shared contract, migration, or plugin backend client: `test:backend` plus any selected contract, runtime, integration, or governance lanes.
- UI component or panel: UI tests, accessibility checks, E2E if workflow changed.
- Runtime/Figma bridge: runtime tests and Figma preflight.
- Security boundary: security tests and governance.
- Performance hot path: performance lane.
- Docs/governance: governance lane.

## Agent Regression Tasks

Agents should be able to complete these safely:

- Add a provider fixture and map it through the adapter contract tests.
- Add a UI state and prove it with Testing Library and accessibility evidence.
- Add a source file and satisfy source-test obligations.
- Add a backend contract and prove API route validation.
- Add a security hardening rule and malicious fixture.
- Add a performance budget for a hot path.
- Update docs and evidence registry without breaking governance.

## Agent Output Quality Rubric

A final response must include:

- changed files
- tests run
- failures or skipped checks
- deferred items
- known risks
- no unsupported claims

Do not claim production support, backend support, live-provider support, or Figma Desktop validation unless the corresponding evidence exists.
