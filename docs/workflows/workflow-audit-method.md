# Workflow Audit Method

FigOps audits workflows with two complementary layers: executable checks and a research-backed rubric. The goal is not to turn every UX judgment into a test. The goal is to make objective defects fail fast and make judgment-heavy review prompts repeatable.

## Executable Checks

Executable checks live in `src/app/workflows/WorkflowAudit.ts` and `src/app/workflows/WorkflowAuditRubric.ts`.

They cover:

- Dead-end workflows and invalid transitions.
- Missing primary actions.
- Missing entry conditions, success states, error states, or test evidence.
- Provider actions without declared provider capabilities.
- Write actions without pending, success, failure, and recovery states.
- Destructive actions without confirmation.
- Backend-required actions that are not marked backend-assisted.
- UI shell labels and next actions drifting from the audited workflow map.

These checks should be expanded through TDD whenever a new workflow risk becomes objective enough to automate.

## Research-Backed Rubric

The scored rubric translates durable HCI, accessibility, security, and product-risk guidance into workflow checks.

| Dimension | What It Checks | Source Basis |
| --- | --- | --- |
| Visibility of system status | Async and provider actions have feedback. | Nielsen Norman Group usability heuristics |
| Recognition over recall | Users get entry context, primary goal, next action, and exits. | Nielsen Norman Group usability heuristics |
| Progressive disclosure | Each workflow has one primary action and bounded choices. | Hick/Hyman decision-time research, cognitive load theory |
| Error prevention and recovery | Risky actions have recovery; destructive actions have confirmation. | Nielsen heuristics, FMEA |
| Provider capability clarity | Provider-dependent actions declare capabilities. | Enterprise diagnostics practice |
| Security, privacy, and trust | Diagnostics, credentials, URLs, and writes are safe and recoverable. | OWASP, NIST Privacy Framework |
| Backend honesty | Backend-only behavior is marked backend-assisted. | Figma plugin runtime constraints |
| Test evidence traceability | Every workflow has concrete test evidence. | FigOps testing governance ADR |

## Manual Review Prompts

Some checks need people:

- **Cognitive walkthrough:** can a designer, developer, and PM predict the next action at each step?
- **Accessibility:** does keyboard and assistive-technology use match WCAG and WAI-ARIA expectations?
- **Fitts:** are frequent controls near context and stable through loading/resizing?
- **FMEA:** what fails, how severe is it, how likely is it, and how recoverable is it?

Manual prompts are part of the audit report. They are not failures by themselves, but they should be completed before broad release.

## TDD Usage

When a workflow issue is found:

1. Add a failing test in `tests/app/workflow-audit-rubric.test.ts` or `tests/app/workflow-map.test.ts`.
2. Encode the smallest objective rule that would catch the issue again.
3. Update the workflow map, UI, or provider behavior.
4. Regenerate or update `docs/workflows/workflow-audit-report.md`.
5. Run focused workflow tests, governance tests, typecheck, lint, and build.

## Evidence

This method is backed by the checked-in source map in `docs/designer-hci-knowledge-base.md`, especially the sections for Workflow and Information Architecture, HCI Principles Applied To FigOps, Accessibility Rules, Trust/Privacy/Security UX, and the Source Map.
