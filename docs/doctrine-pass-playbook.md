# Doctrine Pass Playbook

Use this playbook to apply `docs/engineering-doctrine.md` against the codebase in TDD fashion. The doctrine explains what good looks like. This playbook explains how to turn that into small, evidence-backed code improvements.

**Do a doctrine pass** is the shorthand command for this whole protocol: pass the Engineering Value Gate, choose the relevant doctrine lens, add or confirm a red test, make the smallest useful improvement, verify it, and report the evidence ledger.

## TDD Doctrine Pass Lifecycle

1. **Pass Gate.** Answer the Engineering Value Gate before selecting a pattern, test lane, provider expansion, dependency, or refactor. A pass should make the product easier to use, reduce real risk, deepen provider implementation, make future change cheaper, or remove ambiguity for engineers.
2. **Select Lens.** Choose one or two doctrine lenses, not the whole doctrine. Name the code surface, the reason for the pass, and the expected user/product benefit.
3. **Characterize.** If the surface is large, risky, or poorly understood, add characterization tests first. Capture current behavior before trying to improve structure.
4. **Red.** Add the smallest failing test or governance guard that describes the doctrine gap. Use a unit, contract, architecture, UI, security, performance, or documentation test depending on the surface.
5. **Green.** Make the failing test pass with the smallest code or doc change that respects existing boundaries.
6. **Refactor.** Improve names, split responsibilities, isolate side effects, remove duplication, or move behavior to the right layer while keeping tests green.
7. **Verify.** Run focused verification first, then the relevant governance lanes. Use full verification only when the change is broad enough to justify it.
8. **Record Evidence.** Leave a short evidence ledger in the final answer, checklist, or relevant docs. Name the value gate answer, doctrine lens, finding, red test, code change, verification, and any deferred judgment.

## Stop Conditions

Stop a pass when one of these is true:

- The selected lens has produced one coherent improvement and verification is green.
- The next issue belongs to a different pass type or different code owner.
- The change would cross too many shared contracts without a new characterization test.
- The finding is review-only and cannot be made safer with an immediate automated test.
- The work needs backend, real provider credentials, Figma Desktop import, or user research evidence.

Stopping is not failure. It keeps Kent Beck's small-step loop, Fowler's behavior-preserving refactoring, and Continuous Delivery's fast feedback intact.

## Pass Types

| Pass Type | Primary Lenses | Use It For | Typical Red Test |
| --- | --- | --- | --- |
| Architecture Boundary Pass | Ardalis, Uncle Bob, Cockburn, Fowler | Dependency direction, slice isolation, app composition, generated DTO containment, PublicAPI contracts | Architecture/import/dependency test |
| SOLID And Clean Code Pass | Uncle Bob, Kent Beck, Fowler | Large handlers, composition functions, bridge validators, mixed responsibilities, unclear names | Size/role guard or focused behavior test |
| TDD Refactor Pass | Kent Beck, Feathers, Fowler | Large files, hard-to-test code, risky extraction, legacy-style behavior | Characterization/golden/fixture test |
| Provider Integration Pass | Hohpe/Woolf, Cockburn, Ardalis, OWASP | Provider adapters, diagnostics, mapping, retry, outbox, capability routing | Provider contract/security/resilience test |
| Domain Language Pass | Eric Evans, Fowler, Ardalis | Bounded context vocabulary, value objects, invariants, DTO/domain separation | Domain invariant or boundary contract test |
| UI/HCI Pass | Norman, Nielsen, Shneiderman, Krug, Cooper, WCAG/WAI-ARIA | Plugin workflow, labels, setup wizard, feedback, keyboard flow, status, progressive disclosure | UI behavior, axe, copy, or visual-state test |
| Product Outcome Pass | Torres, Cagan, Perri, Singer | Productized feature readiness, roadmap scope, checklist claims, catalog vs outcome gaps | Product envelope/checklist/workflow test |
| Security And Accessibility Pass | OWASP, WCAG, WAI-ARIA, NIST SSDF, ISO/IEC 27001 | Input validation, redaction, trusted URLs, payload caps, status semantics, compliance posture | Security/a11y/governance test |
| Performance And Resilience Pass | Fowler, Hohpe/Woolf, Continuous Delivery | p50/p95/p99 budgets, cache behavior, retries, outbox replay, stale-while-revalidate, degraded provider state | Performance/resilience/concurrency test |
| Delivery And Release Pass | Humble/Farley, Fowler, Figma | Verification scripts, build/package smoke, release toggles, manifest gates, Figma import preflight | Runtime/release/package/governance test |

## Pass Request Template

Use this when starting a pass:

```text
Doctrine pass:
- Value gate answer:
- Lens:
- Code surface:
- User/product reason:
- Suspected smell:
- First red test:
- Verification lane:
- Stop condition:
```

Example:

```text
Doctrine pass:
- Value gate answer: makes future provider-depth work cheaper by isolating mapping and diagnostics
- Lens: Michael Feathers + Martin Fowler
- Code surface: task-management provider adapter family
- User/product reason: make provider depth safer to extend
- Suspected smell: mapper, transport, diagnostics, and capability logic mixed in one file
- First red test: provider fixture contract still maps PR, branch, and comment diagnostics
- Verification lane: provider contracts + architecture boundaries
- Stop condition: one provider family split with focused tests green
```

## Evidence Ledger

Every doctrine pass should be able to produce this evidence:

| Field | Required Evidence |
| --- | --- |
| value gate answer | Which Engineering Value Gate question justified doing the pass |
| doctrine lens | Which lens or conflict rule drove the pass |
| finding | The concrete code smell, product risk, usability gap, or security concern |
| red test | The failing test or governance guard added before implementation |
| code change | The production or documentation change made to satisfy the test |
| verification | Focused commands run and whether broader checks were needed |
| deferred judgment | Anything left as manual review, backend-only, product discovery, provider credential, or Figma import work |

Evidence beats philosophical claims. A final answer should say what changed and what was verified, not merely that the code is "more SOLID" or "more Fowler-like".

## Automatable vs Review-Only

Prefer automation when the doctrine rule has observable behavior:

- Imports and dependencies
- Message shape and serialization
- Provider mapping and diagnostics
- Security sanitization and redaction
- Accessibility roles, labels, keyboard paths, and live regions
- Performance budgets, p95, p99, call counts, and cache hits
- Runtime, manifest, package, and release checks

Use review-only prompts when judgment is qualitative:

- Is this domain language honest?
- Is the UI reducing cognitive load?
- Is the product scope worth the appetite?
- Is the architecture earning its complexity?
- Is a deferred item truly backend-only?
- Is the workflow designer-native inside Figma?

Review-only does not mean untracked. Record it as manual review evidence or a checklist item.

## Delegation Rules

Use subagents only when work can be split without collisions.

- Give each subagent a single pass type, lens, and code surface.
- Prefer non-overlapping files and non-overlapping slices.
- Shared contracts are a merge point. Do not let separate agents independently change PublicAPI, core IDs, mediator contracts, generated DTO boundaries, or shared security helpers.
- Require each subagent to report its red test, code change, focused verification, and deferred judgment.
- Merge one result at a time and rerun focused verification after each merge point.

Good subagent splits:

- One agent scans UI/HCI pass on `SettingsPanel`; another scans provider integration pass on a single adapter family.
- One agent adds provider contract characterization tests; another updates docs/checklist for backend-only gaps.

Bad subagent splits:

- Multiple agents changing the same panel.
- Multiple agents editing `core` contracts.
- One agent refactoring Application while another changes PublicAPI messages it depends on.

## Applying Passes To Current FigOps Surfaces

Start with these high-value surfaces:

- Large UI panels: run UI/HCI Pass, SOLID And Clean Code Pass, and TDD Refactor Pass.
- Provider adapter families: run Provider Integration Pass, TDD Refactor Pass, Security And Accessibility Pass, and Performance And Resilience Pass.
- PublicAPI and mediator registrations: run Architecture Boundary Pass and Domain Language Pass.
- Productized feature claims: run Product Outcome Pass against `docs/plan-checklist.md`, competitive envelope tests, and workflow tests.
- Release readiness: run Delivery And Release Pass against manifest, package, Figma runtime, and import preflight.

## References

- Doctrine: `docs/engineering-doctrine.md`
- Testing governance: `docs/testing-governance.md`
- Doctrine guard: `tests/docs/engineering-doctrine.test.ts`
- Governance guard: `tests/meta/testing-governance.test.ts`
