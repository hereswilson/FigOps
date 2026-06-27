# Workflow Audit Report

Regenerate with `pnpm docs:workflow-audit`.

Overall automated score: 120/120
Automated percent: 100%

## Automated Scorecard

| Criterion | Status | Score | Summary |
| --- | --- | ---: | --- |
| visibility-of-system-status | pass | 13/13 | Async, provider, comparison, generation, visual review, and write actions need visible pending/success/failure feedback. |
| recognition-over-recall | pass | 13/13 | Each workflow needs visible entry context, a primary goal, a next action, and explicit exits so users do not memorize the flow. |
| progressive-disclosure | pass | 12/12 | A workflow should expose one primary action and keep the number of first-order user choices bounded. |
| error-prevention-and-recovery | pass | 12/12 | Write, destructive, and risky actions need recovery; destructive actions need confirmation. |
| provider-capability-clarity | pass | 13/13 | Provider-dependent actions must declare the required capability so degraded states can be explained. |
| security-privacy-trust | pass | 13/13 | Credential, diagnostics, URL, and provider-write workflows need safe diagnostics, validation, or explicit recovery. |
| backend-honesty | pass | 12/12 | Actions that require backend infrastructure must be marked backend-assisted so plugin-only behavior is not overclaimed. |
| screen-orientation-questions | pass | 10/10 | Every workflow screen must answer where am I, how did I get here, what do I click next, and what does this do. |
| market-evidence-traceability | pass | 10/10 | Every workflow surface must cite market or platform evidence so product flow choices stay grounded. |
| test-evidence-traceability | pass | 12/12 | Every workflow surface must cite test evidence so changes are traceable through the harness. |

## Automated Findings

No automated workflow findings.

## Manual Review Prompts

### Cognitive walkthrough

Have a designer, developer, and PM walk through Overview -> Connect -> Link -> Prepare -> Map -> Generate -> Sync -> Verify -> Status and record where the next action is not obvious.

Evidence: Cognitive walkthrough method, docs/designer-hci-knowledge-base.md#research-validation

### Accessibility

Run keyboard and screen-reader smoke checks for workflow navigation, setup wizard, Pending Sync, codegen actions, and Visual QA overlay controls.

Evidence: WCAG 2.2, WAI-ARIA Authoring Practices Guide

### Fitts and motor effort

Review whether frequent controls are close to their context and remain stable through loading, resizing, and compact panel states.

Evidence: Fitts's Law, docs/designer-hci-knowledge-base.md#fittss-law-and-motor-effort

### FMEA

For each provider-write and local-write action, review severity, likelihood, detectability, and recovery cost before release.

Evidence: FMEA risk review, docs/workflows/workflow-audit-method.md

### Designer Walkthrough Evidence Template

Use this template when recording the `designer-walkthrough-review` manual release
row. It turns the cognitive walkthrough prompt into auditable release evidence.

| field | requirement |
| --- | --- |
| participant role | Record designer, developer, PM, or observer role. |
| Figma environment | Record Desktop/Web, Figma version, OS/browser, file type, and plugin build. |
| stage | Record Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, or Status. |
| activation milestone | Record one of the product activation milestones below when the stage contributes to first value. |
| observed activation path status | Record whether the milestone appeared as Current, Available, Later, hidden, confusing, or not applicable in the Home workflow details. |
| value signal understood | Record whether the participant could explain why the current milestone matters and what useful outcome it proves. |
| expected next action | Record what the participant expected to do before prompting. |
| actual next action | Record what the participant clicked, opened, skipped, or asked about. |
| confusion point | Record unclear labels, repeated controls, hidden recovery, missing status, or provider-console assumptions. |
| task completion | Record pass, fail, assisted, or deferred for the stage. |
| critical confusion unresolved | Record yes/no and link the follow-up issue when the participant could not answer where they were, how they got there, what to click next, or what the action did. |
| release evidence status | Mark pass only when critical workflow confusion has been resolved or explicitly deferred outside the claim. |

Activation milestones to record:

| activation milestone | related workflow evidence |
| --- | --- |
| Connect provider | The user can see whether provider access is usable, degraded, or blocked before investing in handoff work. |
| Link real work item | The selected Figma frame is tied to a real tracked requirement instead of an abstract local note. |
| Read acceptance criteria | The designer can read PM/product requirements inside Figma without switching to the tracker. |
| Generate first handoff package | The selected design produces a reviewable handoff artifact a designer, PM, or developer can inspect. |
| Review pending sync | Failed or deferred writes are visible, recoverable, and safe instead of silently disappearing. |
| Verify build or record QA decision | The handoff loop ends with build comparison evidence, a visual mismatch, or an explicit QA deferral. |

## Potential Improvements

- Add workflow risk ratings after the first real designer/developer/PM walkthrough. The current automated score only proves the map has no known objective anti-patterns.
- Add manual Figma Desktop evidence to this report after an import pass, especially for workflow navigation, clientStorage persistence, Dev Mode codegen, and Visual QA iframe behavior.

## Evidence

- Source model: `src/app/workflows/WorkflowMap.ts`
- Audit rules: `src/app/workflows/WorkflowAudit.ts`
- Rubric: `src/app/workflows/WorkflowAuditRubric.ts`
- Report renderer: `src/app/workflows/WorkflowAuditReport.ts`
- Market evidence: `docs/workflows/market-backed-workflow.md`
- UI alignment: `tests/ui/workflow-map-ui-alignment.test.tsx`
- Governance: `tests/meta/testing-governance.test.ts`
